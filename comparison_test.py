import json
import re

def load_cyjs(path):
    # load Cytoscape .cyjs (with elements -> nodes/edges)
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)

    # ID -> label map 
    id_to_label = {n["data"]["id"]: n["data"].get("EnrichmentMap_GS_DESCR") for n in data["elements"]["nodes"]}

    # collect nodes by label
    nodes = set(label.strip() for label in id_to_label.values())

    # map edges to labels
    edges = set(
        tuple(sorted([id_to_label.get(e["data"]["source"]).strip(), id_to_label.get(e["data"]["target"]).strip()]))
        for e in data["elements"]["edges"]
    )

    return {"nodes": nodes, "edges": edges}


def load_js(path):
    with open(path, "r", encoding="utf-8") as f:
        text = f.read().strip()
    
    wrapper = "var elements ="
    idx = text.find(wrapper)
    if idx != -1:
        # strip the wrapper
        text = text[idx + len(wrapper):].strip()
        # remove trailing semicolon if it exists
        if text.endswith(";"):
            text = text[:-1].strip()
    data = json.loads(text)

    # ID -> label map 
    id_to_label = {n["data"]["id"]: n["data"]["label"] for n in data["nodes"]}

    # collect nodes by label
    nodes = set(label.strip() for label in id_to_label.values())

    # map edges to labels
    edges = set(
        tuple(sorted([id_to_label.get(e["data"]["source"]).strip(), id_to_label.get(e["data"]["target"]).strip()]))
        for e in data["edges"]
    )

    return {"nodes": nodes, "edges": edges}

def compare_networks(cyjs, js):
    node_diff = {
        "only_in_cyjs": cyjs["nodes"] - js["nodes"],
        "only_in_js": js["nodes"] - cyjs["nodes"],
    }
    edge_diff = {
        "only_in_cyjs": cyjs["edges"] - js["edges"],
        "only_in_js": js["edges"] - cyjs["edges"],
    }
    return node_diff, edge_diff

if __name__ == "__main__":
    cyjs_file = "cytoscape_export.cyjs" #get this from cytoscape enrichmentMap
    js_file = "cytoscapeData.js"        #get this from our app output (is what is used in the webapp)

    cyjs_data = load_cyjs(cyjs_file)

    js_data = load_js(js_file)

    node_diff, edge_diff = compare_networks(cyjs_data, js_data)

    print(f"Nodes: {len(cyjs_data['nodes'])}, Edges: {len(cyjs_data['edges'])}")

    if not node_diff["only_in_cyjs"] and not node_diff["only_in_js"] and \
    not edge_diff["only_in_cyjs"] and not edge_diff["only_in_js"]:
        print("✅ Networks are identical")
    else:
        print("=== Node Differences ===")
        print(node_diff)
        print("=== Edge Differences ===")
        print(edge_diff)
