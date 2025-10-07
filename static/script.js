const form = document.getElementById('uploadForm');
const statusBox = document.getElementById('status');
const cyDiv = document.getElementById('cy');
let cy = null;

document.getElementById("zoomIn").addEventListener("click", (e) => {
    e.preventDefault();
    if (!cy) return;
    const newLevel = Math.min((cy.zoom() * 1.2), cy.maxZoom());
    cy.zoom({ level: newLevel, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
});
document.getElementById("zoomOut").addEventListener("click", (e) => {
    e.preventDefault();
    if (!cy) return;
    const newLevel = Math.max((cy.zoom() * 0.8), cy.minZoom());
    cy.zoom({ level: newLevel, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
});

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusBox.innerHTML = 'Loading Network <span class="hourglass">⏳</span>';
    statusBox.className = "";
    cyDiv.innerHTML = ""; // clear previous graph
    if (cy) {
        cy.destroy();
        cy = null;
    }

    let formData = new FormData(form);
    console.log("Submitting form data:", formData);

    try {
        let response = await fetch('http://127.0.0.1:5000/run_activepathways', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            //if error code is returned
            let errorData = await response.json();
            throw new Error(errorData.error || "Server returned an error");
        }

        let data = await response.json();
        console.log("Received data:", data);

        statusBox.textContent = "Graph loaded successfully! ✅";
        statusBox.className = "success";

        const thresholdInput = document.getElementById('threshold');
        const threshold = thresholdInput ? (parseFloat(thresholdInput.value) || 0.375) : 0.375;

        cy = cytoscape({
            container: cyDiv,
            elements: data.elements || [], // make sure Flask sends elements!
            style: [
                // style for all nodes
                {
                    selector: 'node',
                    style: {
                        'label': 'data(label)',
                        'text-valign': 'center',
                        'text-halign': 'center',
                        'text-wrap': 'wrap',
                        'text-max-width': 110,

                        // node size based on significance, smaller pval -> larger node
                        'width': 'mapData(gs_size, 2, 500, 20, 60)',
                        'height': 'mapData(gs_size, 2, 500, 20, 60)',

                        // node color based on p-value
                        // more significant (low pval) -> darker/redder color
                        'background-color': 'mapData(log10_pval, 0, 12.9, #F7F7F7, #EF8A62)',

                        'border-color': '#555',
                        'border-width': 1,
                        'color': '#111',
                        'font-size': 10
                    }
                },

                // style for all edges
                {
                    selector: 'edge',
                    style: {
                        // thicker edges = higher similarity coefficient
                        'width': `mapData(similarity_coefficient, ${threshold}, 1, 1, 5)`,
                        'line-color': '#A6CEE3',
                        'curve-style': 'bezier'
                    }
                },

                // optional: hover effect
                {
                    selector: 'node:selected',
                    style: {
                        'border-width': 2,
                        'border-color': '#5b5959'
                    }
                }
            ],
            layout: {
                name: 'cose',
                padding: 20
            },
            minZoom: 0.1,
            maxZoom: 5  

        });
        cy.resize();

        //shows similarity coefficient on edge click in console (for testing)
        cy.on('tap', 'edge', function(e){
            const edge = e.target;
            console.log('similarity_coefficient:', edge.data('similarity_coefficient'));
            console.log('cutoff threshold:', threshold);
        });

        //shows -log10(pvalue)_max and gs_size on node click in console (for testing)
        cy.on('tap', 'node', function(e){
            const node = e.target;
            console.log('-log10(pvalue)_max:', node.data('log10_pval'));
            console.log('gs_size:', node.data('gs_size'));
        });

    } catch (err) {
    console.error("Error:", err);
    statusBox.textContent = "Something went wrong, please double-check your input files!";
    statusBox.className = "error";
    }
});
