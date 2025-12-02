const form = document.getElementById('uploadForm');
const edgeThresholdInput = document.getElementById('edge_threshold');
const nodeThresholdInput = document.getElementById('node_threshold');
const edgeBubble = document.getElementById('edge_bubble');
const nodeBubble = document.getElementById('node_bubble');
const saveSessionBtn = document.getElementById('saveSession');
const loadSessionBtn = document.getElementById('loadSession');
const newSessionBtn = document.getElementById('newSession');
const exportPdfBtn = document.getElementById('exportPdfBtn');
const statusBox = document.getElementById('status');
const cyDiv = document.getElementById('cy');

const dataControlsWrapper = document.getElementById('dataControlsWrapper');

// const hideLabelsContainer = document.getElementById('hideLabelsContainer'); 
const hideLabelsToggle = document.getElementById('hideLabelsToggle');

let cy = null;
let showPie = false; // global toggle state
let hideLabels = false; // global toggle state for hiding labels
let currentLayoutConfig = null; // store the current layout configuration
let allEdges = []; // store all edges for threshold filtering
let allNodes = []; // store all nodes for threshold filtering
let edgeThresholdTimeout = null; // debounce timer for edge threshold
let nodeThresholdTimeout = null; // debounce timer for node threshold

//set the bubble to the initial value and set up slider handlers
setupSlider('edge_threshold', 'edge_bubble');
setupSlider('node_threshold', 'node_bubble');

// initially disable sliders since no graph is loaded yet
updateSliderState();

// Add click handlers to slider containers to show alerts when disabled
// This works more reliably than trying to capture events on disabled inputs
const edgeSliderContainer = edgeThresholdInput?.closest('.slider-container');
const nodeSliderContainer = nodeThresholdInput?.closest('.slider-container');

if (edgeSliderContainer) {
    edgeSliderContainer.addEventListener('click', (e) => {
        // Only show alert if the slider itself is disabled and user clicked on the slider area
        if (edgeThresholdInput.disabled) {
            // Check if click was on the slider or its track (not on labels)
            const sliderRect = edgeThresholdInput.getBoundingClientRect();
            const clickY = e.clientY;
            const clickX = e.clientX;
            // Check if click is within slider bounds
            if (clickX >= sliderRect.left && clickX <= sliderRect.right && 
                clickY >= sliderRect.top && clickY <= sliderRect.bottom) {
                e.preventDefault();
                e.stopPropagation();
                alert("Can't adjust edge cutoff when no network is loaded.");
            }
        }
    });
}

if (nodeSliderContainer) {
    nodeSliderContainer.addEventListener('click', (e) => {
        // Only show alert if the slider itself is disabled and user clicked on the slider area
        if (nodeThresholdInput.disabled) {
            // Check if click was on the slider or its track (not on labels)
            const sliderRect = nodeThresholdInput.getBoundingClientRect();
            const clickY = e.clientY;
            const clickX = e.clientX;
            // Check if click is within slider bounds
            if (clickX >= sliderRect.left && clickX <= sliderRect.right && 
                clickY >= sliderRect.top && clickY <= sliderRect.bottom) {
                e.preventDefault();
                e.stopPropagation();
                alert("Can't adjust node cutoff when no network is loaded.");
            }
        }
    });
}

if (hideLabelsToggle) {
    hideLabelsToggle.addEventListener('change', (e) => {
        if (!cy) return;
        hideLabels = e.target.checked;
        updateNodeStyles();
    });
}

// LISTENERS 

// cy.ready(function() {
//     populateAllTables();
// });

// // --- Click Handling for Single Element View ---
// cy.on('tap', 'node', function(evt) {
//     displayClickedElementData(evt.target, 'node');
// });

// cy.on('tap', 'edge', function(evt) {
//     displayClickedElementData(evt.target, 'edge');
// });

// // Add an event to restore the full tables when clicking the graph background
// cy.on('tap', function(evt) {
//   if (evt.target === cy) {
//     document.getElementById('node-data').querySelector('h3').innerText = 'All Node Data';
//     document.getElementById('edge-data').querySelector('h3').innerText = 'All Edge Data';
//     populateAllTables(); // Re-populate with the full list
//   }
// });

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

// setup tooltip positioning for fixed position tooltips
const positionTooltip = (button, tooltip) => {
    const rect = button.getBoundingClientRect();
    // position tooltip responsively above the button center
    tooltip.style.left = `${rect.left + rect.width / 2}px`;
    tooltip.style.top = `${rect.top - Math.max(20, rect.height * 0.4)}px`;
    tooltip.style.transform = 'translateX(-50%)';
};

document.querySelectorAll('.cy-controls button').forEach(button => {
    const tooltip = button.querySelector('.tooltip');
    if (!tooltip) return;

    button.addEventListener('mouseenter', () => {
        positionTooltip(button, tooltip);
    });

    // update tooltip position on window resize if tooltip is visible
    window.addEventListener('resize', () => {
        const computedOpacity = window.getComputedStyle(tooltip).opacity;
        if (parseFloat(computedOpacity) > 0) {
            positionTooltip(button, tooltip);
        }
    });
});

// form submit handler
form.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusBox.innerHTML = 'Loading Network <span class="hourglass">⏳</span>';
    statusBox.className = "";
    cyDiv.innerHTML = "";

    removeAllTogglesAndLegends();

    // clear any pending threshold updates
    if (edgeThresholdTimeout) {
        clearTimeout(edgeThresholdTimeout);
        edgeThresholdTimeout = null;
    }
    if (nodeThresholdTimeout) {
        clearTimeout(nodeThresholdTimeout);
        nodeThresholdTimeout = null;
    }

    if (cy) {
        cy.destroy();
        cy = null;
    }
    
    // disable sliders while loading
    updateSliderState();

    const formData = new FormData(form);
    console.log("Submitting form data:", formData);

    try {
        const response = await fetch('/run_activepathways', {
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

        // store all edges and nodes for threshold filtering
        allEdges = data.elements.edges || [];
        allNodes = data.elements.nodes || [];
        console.log('Stored all edges:', allEdges.length);
        console.log('Stored all nodes:', allNodes.length);

        loadSuccessText();
        
        createPieToggle();
        createPieLegend();
        dataControlsWrapper.style.display = 'block';
        
        const edgeThreshold = edgeThresholdInput ? parseFloat(edgeThresholdInput.value) || 0.375 : 0.375;
        const nodeThreshold = nodeThresholdInput ? parseFloat(nodeThresholdInput.value) || 1.0 : 1.0;

        // filter nodes and edges based on initial thresholds
        const filteredNodes = allNodes.filter(node => node.data.pval <= nodeThreshold);
        const visibleNodeIds = new Set(filteredNodes.map(n => n.data.id));
        
        const filteredEdges = allEdges.filter(edge => {
            const meetsEdgeThreshold = edge.data.similarity_coefficient >= edgeThreshold;
            const sourceExists = visibleNodeIds.has(edge.data.source);
            const targetExists = visibleNodeIds.has(edge.data.target);
            return meetsEdgeThreshold && sourceExists && targetExists;
        });

        // store layout configuration (no animation to prevent glitches)
        currentLayoutConfig = { name: 'cose', padding: 20, animate: false };

        // create cytoscape graph with filtered elements
        cy = cytoscape({
            container: cyDiv,
            elements: {
                nodes: filteredNodes,
                edges: filteredEdges
            },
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
                        'width': `mapData(similarity_coefficient, ${edgeThreshold}, 1, 1, 5)`,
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
            layout: currentLayoutConfig,
            minZoom: 0.1,
            maxZoom: 5
        });

        cy.resize();
        
        // enable sliders now that graph is created (cy exists and has nodes)
        updateSliderState();
        
        // hide elements during initial layout to prevent visual glitches
        cy.nodes().style('opacity', 0);
        cy.edges().style('opacity', 0);
        
        // run layout explicitly and reveal after it completes (avoid missing event when animate=false)
        const layout = cy.layout({ ...(currentLayoutConfig || { name: 'cose', padding: 20 }), animate: false });
        layout.one('layoutstop', () => {
            cy.nodes().style('opacity', 1);
            cy.edges().style('opacity', 1);
            cy.fit();
        });
        layout.run();

        // initialize displayed_label data for all nodes
        cy.nodes().forEach(node => {
            const originalLabel = node.data('label') || '';
            node.data('displayed_label', originalLabel);
        });


        cy.on('tap', 'node, edge', function(evt) {
            var element = evt.target;
            var data = element.data(); 

            // call a function to generate and display the table
            displayDataInfo(data);
        });

        // clear the display when clicking the graph background
        cy.on('tap', function(evt) {
            if (evt.target === cy) {
                document.getElementById('data-display').innerHTML = '<p>Click a node or an edge to see its data.</p>';
            }
        });

        // add tap event handlers for debugging console logs
        cy.on('tap', 'edge', (e) => {
            const edge = e.target;
            console.log("data: ", edge.data()); 
            // console.log('similarity_coefficient:', edge.data('similarity_coefficient'));
            // console.log('cutoff threshold:', parseFloat(edgeThresholdInput.value));
        });

        cy.on('tap', 'node', (e) => {
            const node = e.target;
            console.log("data: ", node.data());
            // console.log('subgroupData:', node.data('subgroupData'));
            // console.log('-log10(pvalue)_max:', node.data('log10_pval'));
            // console.log('gs_size:', node.data('gs_size'));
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

// handlers to show alert when slider is clicked while disabled
// Use capture phase to catch events before they're blocked by disabled state
edgeThresholdInput.addEventListener("mousedown", (e) => {
    if (edgeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust edge cutoff when no network is loaded.");
        return false;
    }
}, true); // Use capture phase

edgeThresholdInput.addEventListener("touchstart", (e) => {
    if (edgeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust edge cutoff when no network is loaded.");
        return false;
    }
}, true); // Use capture phase

// handle click on the slider track/thumb area
edgeThresholdInput.addEventListener("click", (e) => {
    if (edgeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust edge cutoff when no network is loaded.");
        return false;
    }
}, true); // Use capture phase

// updates as edge threshold changes
edgeThresholdInput.addEventListener("input", () => {
    if (edgeThresholdInput.disabled) return;

    // update bubble position immediately for smooth slider experience
    setBubblePosition(edgeThresholdInput, edgeBubble);
    
    // clear previous timeout
    if (edgeThresholdTimeout) {
        clearTimeout(edgeThresholdTimeout);
    }
    
    // debounce the filtering to only run after user stops sliding (300ms delay)
    edgeThresholdTimeout = setTimeout(() => {
        const threshold = parseFloat(edgeThresholdInput.value);
        filterEdgesByThreshold(threshold);
        edgeThresholdTimeout = null;
    }, 300);
});

// handlers to show alert when slider is clicked while disabled

// use capture phase to catch events before they're blocked by disabled state
nodeThresholdInput.addEventListener("mousedown", (e) => {
    if (nodeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust node cutoff when no network is loaded.");
        return false;
    }
}, true); // use capture phase

nodeThresholdInput.addEventListener("touchstart", (e) => {
    if (nodeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust node cutoff when no network is loaded.");
        return false;
    }
}, true); // use capture phase

// handle click on the slider track/thumb area
nodeThresholdInput.addEventListener("click", (e) => {
    if (nodeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust node cutoff when no network is loaded.");
        return false;
    }
}, true); // use capture phase

// updates as node threshold changes
nodeThresholdInput.addEventListener("input", () => {
    if (nodeThresholdInput.disabled) return;
    
    // update bubble position immediately for smooth slider experience
    setBubblePosition(nodeThresholdInput, nodeBubble);
    
    // clear previous timeout
    if (nodeThresholdTimeout) {
        clearTimeout(nodeThresholdTimeout);
    }
    
    // debounce the filtering to only run after user stops sliding (300ms delay)
    nodeThresholdTimeout = setTimeout(() => {
        const threshold = parseFloat(nodeThresholdInput.value);
        filterNodesByThreshold(threshold);
        nodeThresholdTimeout = null;
    }, 300);
});


// save session listener
saveSessionBtn.addEventListener('click', () => {
    if (!cy || cy.nodes().length === 0) {
        alert("There is no session to save yet!");
        return;
    }

    // collecting session data
    const sessionData = {
        elements: cy.json().elements,
        style: cy.json().style,
        layout: currentLayoutConfig,
        allEdges: allEdges, // store all edges for threshold filtering
        allNodes: allNodes // store all nodes for threshold filtering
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
