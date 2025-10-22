const form = document.getElementById('uploadForm');
const thresholdInput = document.getElementById('threshold');
const bubble = document.getElementById('bubble');
const saveSessionBtn = document.getElementById('saveSession');
const loadSessionBtn = document.getElementById('loadSession');
const newSessionBtn = document.getElementById('newSession');
const statusBox = document.getElementById('status');
const cyDiv = document.getElementById('cy');

let cy = null;
let showPie = false; // global toggle state
let currentLayoutConfig = null; // store the current layout configuration
let allEdges = []; // store all edges for threshold filtering

setBubble(); //set the bubble to the initial value of the threshold input

//LISTENERS 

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

    const existingToggle = document.getElementById('pieToggle');
    if (existingToggle) existingToggle.parentElement.remove();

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

        // Store all edges for threshold filtering
        allEdges = data.elements.edges || [];
        console.log('Stored all edges:', allEdges.length);
        if (allEdges.length > 0) {
            console.log('Sample edge:', allEdges[0]);
        }
        
        statusBox.textContent = "Graph loaded successfully! ✅";
        statusBox.className = "success";
        
        if (!document.getElementById('pieToggle')) {
            const pieToggleContainer = document.createElement('label');
            pieToggleContainer.innerHTML = `<input type="checkbox" id="pieToggle"> Pie Chart Display`;
            
            // Find the button element
            const runButton = form.querySelector('button[type="submit"]');

            // Insert the toggle just *before* the Run button
            runButton.insertAdjacentElement('beforebegin', pieToggleContainer);

            // attach the event listener once it exists
            document.getElementById('pieToggle').addEventListener('change', (e) => {
                if (!cy) return;
                showPie = e.target.checked;
                updateNodeStyles();
            });
        }


        const threshold = thresholdInput ? parseFloat(thresholdInput.value) || 0.375 : 0.375;

        // Filter edges based on current threshold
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

//updates as threshold changes
thresholdInput.addEventListener("input", handleThresholdChange);


//save session listener
saveSessionBtn.addEventListener('click', () => {
    if (!cy) {
        alert("There is no session to save yet!");
        return;
    }

    //collecting session data
    const sessionData = {
        elements: cy.json().elements,
        style: cy.json().style,
        layout: currentLayoutConfig,
        allEdges: allEdges, // Store all edges for threshold filtering
        currentThreshold: parseFloat(thresholdInput.value)
    }

    const blob = new Blob([JSON.stringify(sessionData, null, 2)], { type: 'application/json' });
    
    // generate a timestamped default filename
    const now = new Date();
    const timestamp = now.toISOString().slice(0, 19).replace(/:/g, '-');
    const defaultFilename = `activePathways_session_${timestamp}.json`;
    
    // simple approach: create download link and trigger it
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

//load session listener 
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

//new session listener 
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


//FUNCTIONS

function setBubble() {
  const value = parseFloat(thresholdInput.value);
  bubble.textContent = value.toFixed(3);

  const min = thresholdInput.min ? thresholdInput.min : 0;
  const max = thresholdInput.max ? thresholdInput.max : 100;
  const percent = ((value - min) / (max - min)) * 100;

  // moves bubble along the slider track
  bubble.style.left = `calc(${percent}%)`;
}

// function to filter edges based on current threshold
function filterEdgesByThreshold(threshold) {
    if (!cy || allEdges.length === 0) {
        console.log('Cannot filter: cy =', !!cy, 'allEdges.length =', allEdges.length);
        return;
    }
    
    
    // filters edges based on similarity coefficient
    const filteredEdges = allEdges.filter(edge => 
        edge.data.similarity_coefficient >= threshold
    );
    
    
    // Update Cytoscape with filtered edges
    cy.batch(() => {
        // remove all current edges
        cy.edges().remove();
        
        // add filtered edges
        cy.add(filteredEdges);
    });
    
    // update edge styles to reflect new threshold
    updateEdgeStyles(threshold);
}

// function to update edge styles based on threshold
function updateEdgeStyles(threshold) {
    if (!cy) return;
    
    cy.style().selector('edge').style({
        'width': `mapData(similarity_coefficient, ${threshold}, 1, 1, 5)`,
        'line-color': '#A6CEE3',
        'curve-style': 'bezier'
    }).update();
}

// enhanced threshold input handler
function handleThresholdChange() {
    setBubble();
    const threshold = parseFloat(thresholdInput.value);
    filterEdgesByThreshold(threshold);
}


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

// helper function to handle file selection for loading session
function selectSessionFile() {
    // create a file input element
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json';
    fileInput.style.display = 'none';
    
    fileInput.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const sessionData = JSON.parse(e.target.result);
                
                // clear current graph if exists
                if (cy) {
                    cy.destroy();
                    cy = null;
                }
                cyDiv.innerHTML = "";
                
                // update status
                statusBox.textContent = "Loading saved session... ⏳";
                statusBox.className = "";
                
                // restore the session
                restoreSession(sessionData);
                
            } catch (error) {
                console.error('Error parsing session file:', error);
                statusBox.textContent = `Error loading session: ${error.message} ❌`;
                statusBox.className = "error";
            }
        };
        
        reader.readAsText(file);
    });
    
    // trigger file selection
    document.body.appendChild(fileInput);
    fileInput.click();
    document.body.removeChild(fileInput);
}

// helper function to clear current session
function clearCurrentSession() {
    // clear current graph
    if (cy) {
        cy.destroy();
        cy = null;
    }
    cyDiv.innerHTML = "";
    
    // remove pie toggle
    const existingToggle = document.getElementById('pieToggle');
    if (existingToggle) existingToggle.parentElement.remove();
    
    // reset state
    showPie = false;
    currentLayoutConfig = null;
    allEdges = [];
    
    // clear status
    statusBox.textContent = "";
    statusBox.className = "";
}



// helper function to check if there's unsaved data
function hasUnsavedData() {
    return cy && cy.nodes().length > 0;
}

// helper function to show confirmation dialog
function confirmAction(message, onConfirm) {
    const confirmed = confirm(message);
    if (confirmed) {
        onConfirm();
    }
}

// function to restore a saved session
function restoreSession(sessionData) {
    try {
        // store the layout configuration
        currentLayoutConfig = sessionData.layout;
        
        // restore all edges and threshold if available
        if (sessionData.allEdges) {
            allEdges = sessionData.allEdges;
        }
        if (sessionData.currentThreshold) {
            thresholdInput.value = sessionData.currentThreshold;
            setBubble();
        }
        
        // create Cytoscape graph with saved data
        cy = cytoscape({
            container: cyDiv,
            elements: sessionData.elements,
            style: sessionData.style,
            layout: sessionData.layout,
            minZoom: 0.1,
            maxZoom: 5
        });
        
        cy.resize();
        
        // recreate the pie toggle if it existed in the original session
        if (!document.getElementById('pieToggle')) {
            const pieToggleContainer = document.createElement('label');
            pieToggleContainer.innerHTML = `<input type="checkbox" id="pieToggle"> Pie Chart Display`;
            
            const runButton = form.querySelector('button[type="submit"]');
            runButton.insertAdjacentElement('beforebegin', pieToggleContainer);
            
            document.getElementById('pieToggle').addEventListener('change', (e) => {
                if (!cy) return;
                showPie = e.target.checked;
                updateNodeStyles();
            });
        }
        
        // apply current pie chart state
        updateNodeStyles();
        
        statusBox.textContent = "Session loaded successfully! ✅";
        statusBox.className = "success";
        
        
    } catch (error) {
        console.error('Error restoring session:', error);
        statusBox.textContent = `Error restoring session: ${error.message} ❌`;
        statusBox.className = "error";
    }
}