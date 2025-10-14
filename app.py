import json
from flask import Flask, request, jsonify
import subprocess
import os
import math
import uuid
import sys
sys.stdout.flush()

app = Flask(__name__, static_url_path='/', static_folder='static')

#route to serve the main HTML page
@app.route("/")
def index():
    return app.send_static_file("index.html")

#route to handle ActivePathways execution
@app.route("/run_activepathways", methods=["POST"])
def run_activepathways():

    #accesses uploaded files from POST request
    pval_file = request.files["pvalue_file"]
    gmt_file = request.files["gmt_file"]
    #optional file, don't always need it 
    fc_file = request.files.get("fc_file") 

    #create unique 8 char directory for current run
    run_id = str(uuid.uuid4())[:8]   
    base_dir = os.path.join("results", run_id)
    input_dir = os.path.join(base_dir, "input")
    output_dir = os.path.join(base_dir, "output")
    #make input and output directories
    os.makedirs(input_dir, exist_ok=True)
    os.makedirs(output_dir, exist_ok=True)

    #save uploaded files to input directory
    pval_path = os.path.join(input_dir, pval_file.filename)
    gmt_path = os.path.join(input_dir, gmt_file.filename)
    fc_path = os.path.join(input_dir, fc_file.filename) if fc_file else None

    pval_file.save(pval_path)
    gmt_file.save(gmt_path)
    if fc_file:
        fc_file.save(fc_path)

    #define output file paths
    cytoscape_prefix = os.path.join(output_dir, "cyto_out_")
    enriched_csv = os.path.join(output_dir, "enriched.csv")

    # read cutoff threshold (optional, default 0.375)
    try:
        threshold = float(request.form.get("threshold", 0.375))
    except (TypeError, ValueError):
        threshold = 0.375

    #build Rscript command
    rscript_path = r"C:\Program Files\R\R-4.5.1\bin\Rscript.exe" #HARDCODED SHOULD NOT STAY THIS WAY
    cmd = [
        rscript_path,
        os.path.abspath("ActivePathways/run_activepathways.R"),
        "-a", pval_path,
        "-c", gmt_path,
        "-d", cytoscape_prefix,
        "-e", enriched_csv,
    ]
    if fc_file:
        cmd.extend(["-b", fc_path])
    
    #attempt run of R Script
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
    except subprocess.CalledProcessError as e:
        return jsonify({"error": e.stderr, "output": e.stdout}), 500
    
    # paths to the outputs
    pathways_txt = os.path.join(output_dir, "cyto_out_pathways.txt")
    gmt_file_out = os.path.join(output_dir, "cyto_out_pathways.gmt")  
    # subgroups_txt = os.path.join(output_dir, "cyto_out_subgroups.txt") #using this for the pie chart on nodes

    # # parse subgroups for pie chart data
    # pie_data = {}
    # with open(subgroups_txt) as f:
    #     for line in f:
    #         parts = line.strip().split("\t")
    #         term_id = parts[0]
    #         subgroup_counts = list(map(int, parts[2:]))
           
    #         # pie_data[term_id] = subgroup_counts

    # generate Cytoscape.js elements
    # parse GMT for edges
    gene_sets = {}
    gs_sizes = {}

    with open(gmt_file_out) as f:
        for line in f:
            parts = line.strip().split("\t")
            gene_sets[parts[0]] = set(parts[2:])
            gs_sizes[parts[0]] = len(parts[2:])
    
    nodes = []
    with open(pathways_txt) as f:
        next(f)  # skip header
        for line in f:
            term_id, term_name, adj_pval = line.strip().split("\t")
            #here log10 pval is calculated for color mapping in Cytoscape.js
            nodes.append({"data": {"id": term_id, "label": term_name, "pval": float(adj_pval), "log10_pval": -1*math.log10(float(adj_pval)), "gs_size": gs_sizes.get(term_id)}})


    edges = []

    ids = list(gene_sets.keys())

    for i in range(len(ids)):
        for j in range(i+1, len(ids)):
            a, b = ids[i], ids[j]
            set_a, set_b = gene_sets[a], gene_sets[b]
            intersection = len(set_a & set_b)
            union = len(set_a | set_b)
            min_size = min(len(set_a), len(set_b))

            if union == 0 or min_size == 0:
                continue  # skip empty sets

            jaccard = intersection / union
            overlap = intersection / min_size
            combined_weight = 0.5 * jaccard + 0.5 * overlap  # weights adjustable later

            if combined_weight >= threshold:
                edges.append({
                    "data": {
                        "id": f"e{i}_{j}",
                        "source": a,
                        "target": b,
                        "similarity_coefficient": combined_weight #here similarity_coefficient is calculated for edge thickness in Cytoscape.js
                    }
                })

    elements = {"nodes": nodes, "edges": edges}

    # write JS file
    cytoscape_js_file = os.path.join(output_dir, "cytoscapeData.js")
    with open(cytoscape_js_file, "w") as f:
        f.write("var elements = ")
        json.dump(elements, f, indent=2)
        f.write(";")
    
    return jsonify({
        "status": "success",
        "log": result.stdout,
        "enriched_pathways_file": enriched_csv,
        "cytoscape_prefix": cytoscape_prefix,
        "elements": elements  #edges and nodes for Cytoscape.js
    })
        




# DID NOT CONSIDER BROWN?FISCHER SITUATION IN SCRIPT - maybe allow for this customization later