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

const hideLabelsToggle = document.getElementById('hideLabelsToggle');

const geneFullTextModal = document.getElementById('fullTextModal');
const geneFullTextCloseBtn = document.getElementById('fullTextCloseBtn');
const modalBackdrop = document.getElementById('modalBackdrop');

let cy = null;
let showPie = false; // global toggle state
let hideLabels = false; // global toggle state for hiding labels
let currentLayoutConfig = null; // store the current layout configuration
let allEdges = []; // store all edges for threshold filtering
let allNodes = []; // store all nodes for threshold filtering
let edgeThresholdTimeout = null; // debounce timer for edge threshold
let nodeThresholdTimeout = null; // debounce timer for node threshold
let midGraphW = cyDiv.clientWidth / 2;
let midGraphH = cyDiv.clientHeight / 2;

//set the bubble to the initial value and set up slider handlers
setupSlider('edge_threshold', 'edge_bubble');
setupSlider('node_threshold', 'node_bubble');

// initially disable sliders since no graph is loaded yet
updateSliderState();

// add click handlers to slider containers to show alerts when disabled
const edgeSliderContainer = edgeThresholdInput?.closest('.slider-container');
const nodeSliderContainer = nodeThresholdInput?.closest('.slider-container');

if (edgeSliderContainer) {
    edgeSliderContainer.addEventListener('click', (e) => {
        // only show alert if the slider itself is disabled and user clicked on the slider area
        if (edgeThresholdInput.disabled) {
            // check if click was on the slider 
            const sliderRect = edgeThresholdInput.getBoundingClientRect();
            const clickY = e.clientY;
            const clickX = e.clientX;
            // check if click is within slider bounds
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
        // only show alert if the slider itself is disabled and user clicked on the slider area
        if (nodeThresholdInput.disabled) {
            // check if click was on the slider
            const sliderRect = nodeThresholdInput.getBoundingClientRect();
            const clickY = e.clientY;
            const clickX = e.clientX;
            // check if click is within slider bounds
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
// zoom button
document.getElementById("zoomIn").addEventListener("click", (e) => {
    e.preventDefault();
    if (!cy) return;
    const newLevel = Math.min(cy.zoom() * 1.2, cy.maxZoom());
    cy.zoom({
        level: newLevel,
        renderedPosition: { x: midGraphW, y: midGraphH }
    });
});

document.getElementById("zoomOut").addEventListener("click", (e) => {
    e.preventDefault();
    if (!cy) return;
    const newLevel = Math.max(cy.zoom() * 0.8, cy.minZoom());
    cy.zoom({
        level: newLevel,
        renderedPosition: { x: midGraphW, y: midGraphH }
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

        // store all edges and nodes for threshold filtering
        allEdges = data.elements.edges || [];
        allNodes = data.elements.nodes || [];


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
                        'border-width': 3,
                        'border-color': '#FFE656',
                    }
                },
                {
                    selector: 'edge:selected',
                    style: {
                        'width': `mapData(similarity_coefficient, ${edgeThreshold}, 1, 2, 6)`,
                        'line-color': '#FFE656',
                        'opacity': 1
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
            const selected = cy.$(':selected');
            
            // if the clicked element is already selected and there are other selected elements, show all selected, otherwise just the clicked element
            if (selected.length > 1 && element.selected()) {
                updateTableFromSelection();
            } else {
                // show single element or update selection display
                var data = element.data();
                displayDataInfo(data, element);
            }
        });

        // update table when selection changes (ctrl+click, etc.)
        cy.on('select', 'node, edge', function(evt) {
            updateTableFromSelection();
        });

        cy.on('unselect', 'node, edge', function(evt) {
            updateTableFromSelection();
        });

        // show all nodes data when clicking the graph background
        cy.on('tap', function(evt) {
            if (evt.target === cy) {
                // deselect all elements
                cy.$(':selected').unselect();
                // show all nodes data
                displayAllData('node');
            }
        });

        // apply style based on toggled pie chart check
        updateNodeStyles();
        
        // initialize tables with all nodes and edges data
        displayAllData('node');
        displayAllData('edge');
        // ensure node tab is active by default
        openTab(null, 'node-data');

    } catch (err) {
        console.error("Error:", err);
        statusBox.textContent = `Error: ${err.message}`;
        statusBox.className = "error";
    }
    resetFileInputs();
});

// handlers to show alert when slider is clicked while disabled
// use capture phase to catch events before they're blocked by disabled state
edgeThresholdInput.addEventListener("mousedown", (e) => {
    if (edgeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust edge cutoff when no network is loaded.");
        return false;
    }
}, true); // use capture phase

edgeThresholdInput.addEventListener("touchstart", (e) => {
    if (edgeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust edge cutoff when no network is loaded.");
        return false;
    }
}, true); // use capture phase

// handle click on the slider track/thumb area
edgeThresholdInput.addEventListener("click", (e) => {
    if (edgeThresholdInput.disabled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("Can't adjust edge cutoff when no network is loaded.");
        return false;
    }
}, true); // use capture phase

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

// add listener to close button for gene list
if (geneFullTextCloseBtn) {
    geneFullTextCloseBtn.addEventListener('click', () => {
        if (geneFullTextModal) {
            geneFullTextModal.style.display = 'none'; // hide modal
            modalBackdrop.style.display = 'none'; // hide backdrop 
        }
    });
}