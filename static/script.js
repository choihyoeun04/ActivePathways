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

        statusBox.textContent = "Graph loaded successfully! ✅";
        statusBox.className = "success";
        
        cy = cytoscape({
            container: cyDiv,
            elements: data.elements || [], // make sure Flask sends elements!
            style: [
            { selector: 'node', style: { 'label': 'data(label)', 'background-color': '#0074D9' } },
            { selector: 'edge', style: { 'width': 2, 'line-color': '#aaa' } }
            ],
            layout: { name: 'cose' },
            minZoom: 0.1,
            maxZoom: 5
        });
        cy.resize();

    } catch (err) {
    console.error("Error:", err);
    statusBox.textContent = "Something went wrong, please double-check your input files!";
    statusBox.className = "error";
    }
});
