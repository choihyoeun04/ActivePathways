from flask import Flask, request, jsonify
import subprocess
import os
import uuid

app = Flask(__name__)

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
    pval_path = os.path.join(input_dir, "input_pvalues.tsv")
    gmt_path = os.path.join(input_dir, "genesets.gmt")
    fc_path = os.path.join(input_dir, "input_fc.tsv") if fc_file else None

    pval_file.save(pval_path)
    gmt_file.save(gmt_path)
    if fc_file:
        fc_file.save(fc_path)

    #define output file paths
    cytoscape_prefix = os.path.join(output_dir, "cyto_out_")
    enriched_csv = os.path.join(output_dir, "enriched.csv")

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
        return jsonify({"error": e.stderr}), 500

    return jsonify({
        "status": "success",
        "log": result.stdout,
        "enriched_pathways_file": enriched_csv,
        "cytoscape_prefix": cytoscape_prefix
    })

#DID NOT CONSIDER BROWN?FISCHER SITUATION IN SCRIPT