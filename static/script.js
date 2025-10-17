const form = document.getElementById('uploadForm');
const statusBox = document.getElementById('status');
const cyDiv = document.getElementById('cy');
let cy = null;
let showPie = false; // global toggle state

// zoom button
document.getElementById("zoomIn").addEventListener("click", (e) => {
    e.preventDefault();
    if (!cy) return;
    const newLevel = Math.min(cy.zoom() * 1.2, cy.maxZoom());
    cy.zoom({
        level: newLevel,
        renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 }
    });
});

document.getElementById("zoomOut").addEventListener("click", (e) => {
    e.preventDefault();
    if (!cy) return;
    const newLevel = Math.max(cy.zoom() * 0.8, cy.minZoom());
    cy.zoom({
        level: newLevel,
        renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 }
    });
});

// pie toggle handler
document.getElementById('pieToggle').addEventListener('change', (e) => {
    if (!cy) return;
    showPie = e.target.checked;
    updateNodeStyles();
});

// applies style changes for various situations
function updateNodeStyles() {
    const style = cy.style();

    if (showPie) {

        // reset all nodes before applying pies
        cy.batch(() => {
            cy.nodes().forEach(node => {
                const data = node.data();
                const style = {
                    'pie-size': '100%',
                    'pie-start-angle': '270deg'
                };

                let i = 1;
            
                while (data[`pie-${i}-background-color`]) {
                    style[`pie-${i}-background-color`] = data[`pie-${i}-background-color`];
                    style[`pie-${i}-background-size`] = data[`pie-${i}-background-size`];
                    i++;
                }

                // apply the computed style to the node
                node.style(style);
            });
        });
    }
    
    else {
        cy.batch(() => {
            cy.nodes().forEach(node => {
                node.style({
                    'pie-size': 0,
                });
            });
        });
    }

    style.update();
}

// form submit handler
form.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusBox.innerHTML = 'Loading Network <span class="hourglass">⏳</span>';
    statusBox.className = "";
    cyDiv.innerHTML = "";

    if (cy) {
        cy.destroy();
        cy = null;
    }

    const formData = new FormData(form);
    console.log("Submitting form data:", formData);

    try {
        const response = await fetch('http://127.0.0.1:5000/run_activepathways', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || "Server returned an error");
        }

        const data = await response.json();
        console.log("Received data:", data);

        statusBox.textContent = "Graph loaded successfully! ✅";
        statusBox.className = "success";

        const thresholdInput = document.getElementById('threshold');
        const threshold = thresholdInput ? parseFloat(thresholdInput.value) || 0.375 : 0.375;

        // create cytoscape graph
        cy = cytoscape({
            container: cyDiv,
            elements: data.elements || [],
            style: [
                {
                    selector: 'node',
                    style: {
                        'label': 'data(label)',
                        'text-valign': 'center',
                        'text-halign': 'center',
                        'text-wrap': 'wrap',
                        'text-max-width': 110,
                        'width': 'mapData(gs_size, 2, 500, 20, 60)',
                        'height': 'mapData(gs_size, 2, 500, 20, 60)',
                        'background-color': 'mapData(log10_pval, 0, 12.9, #F7F7F7, #EF8A62)',
                        'border-color': '#555',
                        'border-width': 1,
                        'color': '#111',
                        'font-size': 10
                    }
                },
                {
                    selector: 'edge',
                    style: {
                        'width': `mapData(similarity_coefficient, ${threshold}, 1, 1, 5)`,
                        'line-color': '#A6CEE3',
                        'curve-style': 'bezier'
                    }
                },
                {
                    selector: 'node:selected',
                    style: {
                        'border-width': 2,
                        'border-color': '#5b5959'
                    }
                }
            ],
            layout: { name: 'cose', padding: 20 },
            minZoom: 0.1,
            maxZoom: 5
        });

        cy.resize();

        // debugging console logs
        cy.on('tap', 'edge', (e) => {
            const edge = e.target;
            console.log('similarity_coefficient:', edge.data('similarity_coefficient'));
            console.log('cutoff threshold:', threshold);
        });

        cy.on('tap', 'node', (e) => {
            const node = e.target;
            console.log('subgroupData:', node.data('subgroupData'));
            console.log('-log10(pvalue)_max:', node.data('log10_pval'));
            console.log('gs_size:', node.data('gs_size'));
        });

        // apply style based on toggled pie chart check
        updateNodeStyles();

    } catch (err) {
        console.error("Error:", err);
        statusBox.textContent = `Error: ${err.message} ❌`;
        statusBox.className = "error";
    }
});
