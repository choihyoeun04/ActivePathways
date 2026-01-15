import re
import json
import os
import math

BASE_DIR = os.path.abspath(os.path.dirname(__file__))

def get_sep(file_path):
    # determine separator based on file extension
    file_ext = os.path.splitext(file_path)[1].lower()
    
    if file_ext == '.csv':
        separator = ','
    elif file_ext in ('.tsv', '.txt'):
        separator = '\t'
    else:
        separator = None # should never reach here due to prior validation

    return separator

#split instruct line into lists we can use later
def parse_instruct(instruct_line):
    match = re.search(
        r'piechart:\s*attributelist="([^"]+)"\s*colorlist="([^"]+)"(?:\s*showlabels=(\w+))?', instruct_line
    )

    if not match:
        return None
    
    attributes = match.group(1).split(',')
    colors = match.group(2).split(',')
    showlabels = match.group(3)
    showlabels = showlabels and showlabels.lower() == 'true'

    return {
        "attributes": attributes,
        "colors": colors,
        "showlabels": showlabels,
    }

#building on node data
def make_node(term_id, instruct_info, subgroup_row):
    #adds pie data only for the relevant attributes (those with value of 1)

    attributes = instruct_info["attributes"]
    colors = instruct_info["colors"]

    #get active subgroups (columns with value 1)
    active_indices = [i for i, attr in enumerate(attributes) if subgroup_row.get(attr, 0) == 1]

    n_active = len(active_indices) #should always be > 0

    size_each = 100 / n_active

    node = {
        "data": {
            "id": term_id,
            "pie-labels": [attributes[i] for i in active_indices],
            "showlabels": instruct_info["showlabels"],
            "subgroupData": subgroup_row.to_dict()
        }
    }

    # Only create slices for active subgroups
    for j, i in enumerate(active_indices):
        node["data"][f'pie-{j+1}-background-color'] = colors[i]
        node["data"][f'pie-{j+1}-background-size'] = size_each

    return node

def create_app():
    from flask import Flask, request, jsonify
    import uuid
    import pandas as pd
    import subprocess
    
    app = Flask(__name__, static_url_path='/', static_folder='static')

    #route to serve the main HTML page
    @app.route("/")
    def index():
        return app.send_static_file("index.html")

    #route to serve example files
    @app.route("/get_example_files")
    def get_example_files():
        try:
            examples_dir = os.path.join(BASE_DIR, "static", "examples")
            
            with open(os.path.join(examples_dir, "example_pvalues.tsv"), 'r') as f:
                pvalues_content = f.read()
            
            with open(os.path.join(examples_dir, "example_foldchange.tsv"), 'r') as f:
                foldchange_content = f.read()
                
            with open(os.path.join(examples_dir, "example_pathways.gmt"), 'r') as f:
                gmt_content = f.read()
            
            return jsonify({
                "pvalues": {
                    "filename": "example_pvalues.tsv",
                    "content": pvalues_content
                },
                "foldchange": {
                    "filename": "example_foldchange.tsv", 
                    "content": foldchange_content
                },
                "gmt": {
                    "filename": "example_pathways.gmt",
                    "content": gmt_content
                }
            })
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    #route to handle ActivePathways execution
    @app.route("/run_activepathways", methods=["POST"])
    def run_activepathways():
        import tempfile 
        import shutil

        #accesses uploaded files from POST request
        pval_file = request.files["pvalue_file"]
        gmt_file = request.files["gmt_file"]
        #optional file, don't always need it 
        fc_file = request.files.get("fc_file") 
        #optional depending on whether we have fc file or not
        constraints_vector_json = request.form.get('constraints_vector')
        # initialize to None
        constraints_r_vector_str = None

        # #create unique 8 char directory for current run
        # run_id = str(uuid.uuid4())[:8]   

        #create temp directories for input and output
        base_dir = tempfile.mkdtemp()
        input_dir = os.path.join(base_dir, "input")
        output_dir = os.path.join(base_dir, "output")
        #create input and output directories
        os.makedirs(input_dir)  
        os.makedirs(output_dir) 

        #save uploaded files to input directory
        pval_path = os.path.join(input_dir, pval_file.filename)
        gmt_path = os.path.join(input_dir, gmt_file.filename)
        fc_path = os.path.join(input_dir, fc_file.filename) if fc_file else None

        pval_file.save(pval_path)
        gmt_file.save(gmt_path)
        if fc_file:
            fc_file.save(fc_path)
            if constraints_vector_json:
                try:
                    # decode the JSON string back into a Python list
                    constraints_list = json.loads(constraints_vector_json) 
                    
                    # format into R vector string
                    constraints_r_vector_str = "c(" + ", ".join(map(str, constraints_list)) + ")"
        
                except json.JSONDecodeError:
                    # handle JSON decode error
                    pass

        #input validation for fc and pval files (don't need to check for mismatch if there is no fc file)
        if fc_file:
            try:
                # read pval and fc files
                df_pval = pd.read_csv(pval_path, sep= get_sep(pval_path), index_col=0)
                df_fc = pd.read_csv(fc_path, sep= get_sep(fc_path), index_col=0)

                # remove rows with any NA values
                cleaned_pval = df_pval.dropna()
                cleaned_fc = df_fc.dropna()

                # check that both files have the same dimensions (rows and columns)
                if cleaned_pval.shape != cleaned_fc.shape:
                    error_msg = f"P-value file and FC file have different dimensions: P-value {cleaned_pval.shape} vs. FC {cleaned_fc.shape}."
                    raise ValueError(error_msg)

                # check that both files have the same indices
                if not cleaned_pval.index.equals(cleaned_fc.index):
                    error_msg = "P-value file and FC file have mismatched row names."
                    raise ValueError(error_msg)

                # check that they have the same column names
                if not cleaned_pval.columns.equals(cleaned_fc.columns):
                    error_msg = "P-value file and FC file have mismatched column names."
                    raise ValueError(error_msg)

            except Exception as e:
                # clean up temp directories before returning error
                shutil.rmtree(base_dir)
                return jsonify({"error": f"{e}"}), 400

        #define output file paths
        cytoscape_prefix = os.path.join(output_dir, "cyto_out_")
        enriched_csv = os.path.join(output_dir, "enriched.csv")

        # read cutoff threshold (optional, default 0.375)
        try:
            threshold = float(request.form.get("threshold", 0.375))
        except (TypeError, ValueError):
            threshold = 0.375

        #build Rscript command
        # reads the path from a system environment variable called RSCRIPT_PATH
        rscript_path = os.environ.get("RSCRIPT_PATH")

        #for the subprocess run
        r_script_path_abs = os.path.join(BASE_DIR, "ActivePathways/run_activepathways.R")

        if not rscript_path:
            # handle error if the variable is missing
            return jsonify({"error": "RSCRIPT_PATH environment variable not set."}), 500    
        
        cmd = [
            rscript_path,
            r_script_path_abs,
            "-a", pval_path,
            "-c", gmt_path,
            "-d", cytoscape_prefix,
            "-e", enriched_csv,
        ]
    
        if fc_file:
            cmd.extend(["-b", fc_path])
            if constraints_r_vector_str:
                cmd.extend(["-f", constraints_r_vector_str])

        #attempt run of R Script
        try:
            result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        except subprocess.CalledProcessError as e:
            #clean up temp directories before returning error
            shutil.rmtree(base_dir)
            return jsonify({"error": e.stderr, "output": e.stdout}), 500
        
        # paths to the outputs
        pathways_txt = os.path.join(output_dir, "cyto_out_pathways.txt")
        gmt_file_out = os.path.join(output_dir, "cyto_out_pathways.gmt")  
        #using this for the pie chart on nodes
        subgroups_txt = os.path.join(output_dir, "cyto_out_subgroups.txt")

        # generate Cytoscape.js elements
        # parse GMT for edges
        gene_sets = {}
        gs_sizes = {}

        with open(gmt_file_out) as f:
            for line in f:
                parts = line.strip().split("\t")
                gene_sets[parts[0]] = set(parts[2:])
                gs_sizes[parts[0]] = len(parts[2:])
        
        nodes = {}

        # parse subgroups for pie chart data
        # read the txt file
        subgroupData = pd.read_csv(subgroups_txt, sep="\t", engine="python")

        for _, row in subgroupData.iterrows():
            term_id = row["term_id"]
            instruct = parse_instruct(row["instruct"])
            if not instruct:
                continue

            # build node with full subgroup info
            node = make_node(term_id, instruct, row)
            nodes[term_id] = node

        with open(pathways_txt) as f:
            next(f)  # skip header
            for line in f:
                term_id, term_name, adj_pval = line.strip().split("\t")
                
                #here log10 pval is calculated for color mapping in Cytoscape.js
                nodes[term_id]["data"].update({
                    "id": term_id, 
                    "label": term_name, 
                    "displayed_label" : term_name,
                    "pval": float(adj_pval),
                    "log10_pval": -1*math.log10(float(adj_pval)), 
                    "gs_size": gs_sizes.get(term_id)})


        # final nodes list
        nodes = list(nodes.values())
        edges = []

        ids = list(gene_sets.keys())

        for i in range(len(ids)):
            for j in range(i+1, len(ids)):
                a, b = ids[i], ids[j]
                set_a, set_b = gene_sets[a], gene_sets[b]
                intersection = len(set_a & set_b)
                shared_genes_set = list(set_a & set_b)
                union = len(set_a | set_b)
                min_size = min(len(set_a), len(set_b))


                if union == 0 or min_size == 0:
                    continue  # skip empty sets

                jaccard = intersection / union
                overlap = intersection / min_size
                combined_weight = 0.5 * jaccard + 0.5 * overlap  # weights adjustable later

                shared_interaction_string = ", ".join(sorted(list(shared_genes_set)))

                # always add edges, frontend handles threshold filtering
                edges.append({
                    "data": {
                        "id": f"e{i}_{j}",
                        "source": a,
                        "target": b,
                        "similarity_coefficient": combined_weight, #here similarity_coefficient is calculated for edge thickness in Cytoscape.js
                        "overlap_size": intersection,
                        "overlap_genes": shared_interaction_string
                    }
                })

        elements = {"nodes": nodes, "edges": edges}

        # write JS file
        cytoscape_js_file = os.path.join(output_dir, "cytoscapeData.js")
        with open(cytoscape_js_file, "w") as f:
            f.write("var elements = ")
            json.dump(elements, f, indent=2)
            f.write(";")
        
        #clean up temp directories before returning success
        shutil.rmtree(base_dir)

        return jsonify({
            "status": "success",
            "log": result.stdout,
            "enriched_pathways_file": enriched_csv,
            "cytoscape_prefix": cytoscape_prefix,
            "elements": elements  #edges and nodes for Cytoscape.js
        })
    
    return app
            




