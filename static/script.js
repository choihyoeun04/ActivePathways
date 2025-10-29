const form = document.getElementById('uploadForm');
const edgeThresholdInput = document.getElementById('edge_threshold');
const nodeThresholdInput = document.getElementById('node_threshold');
const edgeBubble = document.getElementById('edge_bubble');
const nodeBubble = document.getElementById('node_bubble');
const saveSessionBtn = document.getElementById('saveSession');
const loadSessionBtn = document.getElementById('loadSession');
const newSessionBtn = document.getElementById('newSession');
const statusBox = document.getElementById('status');
const cyDiv = document.getElementById('cy');

let cy = null;
let showPie = false; // global toggle state
let hideLabels = false; // global toggle state for hiding labels
let currentLayoutConfig = null; // store the current layout configuration
let allEdges = []; // store all edges for threshold filtering
let allNodes = []; // store all nodes for threshold filtering

//set the bubble to the initial value and set up slider handlers
setupSlider('edge_threshold', 'edge_bubble');
setupSlider('node_threshold', 'node_bubble');


// LISTENERS 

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

// form submit handler
form.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusBox.innerHTML = 'Loading Network <span class="hourglass">⏳</span>';
    statusBox.className = "";
    cyDiv.innerHTML = "";

    removeAllTogglesAndLegends();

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
        console.log("Data elements:", data.elements);
        console.log("Data elements edges:", data.elements?.edges);
        console.log("Data elements nodes:", data.elements?.nodes);

        // store all edges for threshold filtering
        allEdges = data.elements.edges || [];
        console.log('Stored all edges:', allEdges.length);
        if (allEdges.length > 0) {
            console.log('Sample edge:', allEdges[0]);
        }

        loadSuccessText();
        
        createPieToggle();
        createPieLegend();
        createHideLabelsToggle();


        const threshold = edgeThresholdInput ? parseFloat(edgeThresholdInput.value) || 0.375 : 0.375;

        // filter edges based on current threshold
        const filteredEdges = allEdges.filter(edge => 
            edge.data.similarity_coefficient >= threshold
        );
        
        const filteredElements = {
            nodes: data.elements.nodes || [],
            edges: filteredEdges
        };

        // store layout configuration
        currentLayoutConfig = { name: 'cose', padding: 20 };

        // create cytoscape graph
        cy = cytoscape({
            container: cyDiv,
            elements: filteredElements,
            style: [
                {
                    selector: 'node',
                    style: {
                        'label': 'data(displayed_label)',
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

        // initialize displayed_label data for all nodes
        cy.nodes().forEach(node => {
            const originalLabel = node.data('label') || '';
            node.data('displayed_label', originalLabel);
        });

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
        statusBox.textContent = `Error: ${err.message}`;
        statusBox.className = "error";
    }
    resetFileInputs();
});

// updates as threshold changes
edgeThresholdInput.addEventListener("input", handleThresholdChange);


// save session listener
saveSessionBtn.addEventListener('click', () => {
    if (!cy) {
        alert("There is no session to save yet!");
        return;
    }

    // collecting session data
    const sessionData = {
        elements: cy.json().elements,
        style: cy.json().style,
        layout: currentLayoutConfig,
        allEdges: allEdges // store all edges for threshold filtering
    }

    const blob = new Blob([JSON.stringify(sessionData, null, 2)], { type: 'application/json' });
    
    // generate a timestamped default filename
    const now = new Date();
    const timestamp = now.toISOString().slice(0, 19).replace(/:/g, '-');
    const defaultFilename = `activePathways_session_${timestamp}.json`;
    
    // create download link and trigger it
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = defaultFilename;
    
    // add to DOM and click
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
    // clean up
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);

});

// load session listener 
loadSessionBtn.addEventListener('click', () => {
    // check if there's unsaved data and show confirmation
    if (hasUnsavedData()) {
        confirmAction(
            "WARNING: Your current session may not have been saved!\n\n" +
            "Are you sure you want to load a different session? " +
            "This will replace your current work.\n\n" +
            "Click OK to continue or Cancel to keep your current session.",
            () => {
                // user confirmed, proceed with file selection
                selectSessionFile();

            }
        );
    } else {
        // no unsaved data, proceed directly
        selectSessionFile();
    }
});

// new session listener 
newSessionBtn.addEventListener('click', () => {
    // check if there's unsaved data and show confirmation
    if (hasUnsavedData()) {
        confirmAction(
            "WARNING: Your current session may not have been saved!\n\n" +
            "Are you sure you want to start a new session? " +
            "This will clear your current work.\n\n" +
            "Click OK to continue or Cancel to keep your current session.",
            () => {
                // user confirmed, proceed with clearing session
                clearCurrentSession();
            }
        );
    } else {
        // no unsaved data, proceed directly
        clearCurrentSession();
    }
});


