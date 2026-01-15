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
const useExampleBtn = document.getElementById('useExampleBtn');

const dataControlsWrapper = document.getElementById('dataControlsWrapper');

const hideLabelsToggle = document.getElementById('hideLabelsToggle');

const geneFullTextModal = document.getElementById('fullTextModal');
const geneFullTextCloseBtn = document.getElementById('fullTextCloseBtn');
const previewModal = document.getElementById('previewModal');
const previewCloseBtn = document.getElementById('previewCloseBtn');
const previewTitle = document.getElementById('previewTitle');
const previewContent = document.getElementById('previewContent');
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
let numCVColumns = 0; // number of columns in the constraints vector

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

// example data button handler
useExampleBtn.addEventListener('click', async () => {
    try {
        useExampleBtn.disabled = true;
        useExampleBtn.textContent = 'Loading...';
        
        const response = await fetch('/get_example_files');
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to load example files');
        }
        
        // create File objects from the text content
        const pvalFile = new File([data.pvalues.content], data.pvalues.filename, { type: 'text/tab-separated-values' });
        const fcFile = new File([data.foldchange.content], data.foldchange.filename, { type: 'text/tab-separated-values' });
        const gmtFile = new File([data.gmt.content], data.gmt.filename, { type: 'text/plain' });
        
        // create DataTransfer objects to set files
        const pvalTransfer = new DataTransfer();
        pvalTransfer.items.add(pvalFile);
        document.querySelector('input[name="pvalue_file"]').files = pvalTransfer.files;
        
        const fcTransfer = new DataTransfer();
        fcTransfer.items.add(fcFile);
        document.querySelector('input[name="fc_file"]').files = fcTransfer.files;
        
        const gmtTransfer = new DataTransfer();
        gmtTransfer.items.add(gmtFile);
        document.querySelector('input[name="gmt_file"]').files = gmtTransfer.files;
        
        // trigger change events to update UI
        document.querySelector('input[name="pvalue_file"]').dispatchEvent(new Event('change'));
        document.querySelector('input[name="fc_file"]').dispatchEvent(new Event('change'));
        document.querySelector('input[name="gmt_file"]').dispatchEvent(new Event('change'));
        
        statusBox.innerHTML = 'Example files loaded successfully!';
        statusBox.className = 'success';
        
    } catch (error) {
        statusBox.innerHTML = `Error loading example files: ${error.message}`;
        statusBox.className = 'error';
    } finally {
        useExampleBtn.disabled = false;
        useExampleBtn.textContent = 'Use Example Data';
    }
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

// used to update for constraint vectors based on FC file columns
document.addEventListener('DOMContentLoaded', () => {
    const fcFileInput = document.querySelector('input[name="fc_file"]');
    const pvalFileInput = document.querySelector('input[name="pvalue_file"]');
    const gmtFileInput = document.querySelector('input[name="gmt_file"]');
    const constraintContainer = document.getElementById('fcConstraintContainer');

    // file input change handlers for pval, fc file, and gmt file
    if (pvalFileInput) {
        pvalFileInput.addEventListener('change', (e) => {
            const pvalFile = e.target.files[0];
            const filenameDisplay = document.querySelector('.filename-display[data-for="pvalue_file"]');
            
            if (!pvalFile) {
                if (filenameDisplay) filenameDisplay.textContent = '';
                return;
            }
            
            if (filenameDisplay) {
                filenameDisplay.textContent = pvalFile.name;
            }
            clearStatusDisplay();
            
            const fileName = pvalFile.name;
            const fileExtension = fileName.substring(fileName.lastIndexOf('.')).toLowerCase();
            if (fileExtension !== '.csv' && fileExtension !== '.tsv') {
                loadErrorText(`"${fileExtension}" is not a recognized P-value file extension format. Please upload a .csv or .tsv file.`);
                e.target.value = null;
                if (filenameDisplay) filenameDisplay.textContent = '';
                return;
            }

        });
    }

    if (gmtFileInput) {
        gmtFileInput.addEventListener('change', (e) => {
            const gmtFile = e.target.files[0];
            const filenameDisplay = document.querySelector('.filename-display[data-for="gmt_file"]');
            
            if (!gmtFile) {
                if (filenameDisplay) filenameDisplay.textContent = '';
                return;
            }
            
            if (filenameDisplay) {
                filenameDisplay.textContent = gmtFile.name;
            }
            clearStatusDisplay();
            
            const fileName = gmtFile.name;
            const fileExtension = fileName.substring(fileName.lastIndexOf('.')).toLowerCase();
            if (fileExtension !== '.gmt') {
                loadErrorText(`"${fileExtension}" is not a recognized GMT file extension format. Please upload a .gmt file.`);
                e.target.value = null;
                if (filenameDisplay) filenameDisplay.textContent = '';
                return;
            }

        });
    }

    if (fcFileInput) {
        fcFileInput.addEventListener('change', (e) => {
            const fcFile = e.target.files[0];
            const filenameDisplay = document.querySelector('.filename-display[data-for="fc_file"]');
            if (filenameDisplay) {
                filenameDisplay.textContent = fcFile ? fcFile.name : '';
            }
            clearStatusDisplay();
            
            if (!fcFile) {
                // no file selected, hide the constraints container
                if (constraintContainer) constraintContainer.style.display = 'none';
                return;
            }

            const fileName = fcFile.name;
            const fileExtension = fileName.substring(fileName.lastIndexOf('.')).toLowerCase();
            let separator = null;
            
            // determine separator based on extension
            if (fileExtension === '.csv') {
                separator = ',';
            } else if (fileExtension === '.tsv') {
                separator = '\t';
            } else {
                // handle invalid file extension error using statusBox
                loadErrorText(`"${fileExtension}" is not a recognized FC file extension format. Please upload a .csv or .tsv file.`);
                e.target.value = null; 
                if (constraintContainer) constraintContainer.style.display = 'none';
                return;
            }

            // reading a couple of lines to determine the file columns
            const reader = new FileReader();
            
            reader.onload = (event) => {
                const text = event.target.result;
                const headerLine = text.split('\n')[0];
                
                // split using detected separator (tab or comma)
                const headersTab = headerLine.split(separator);
                const numCols = headersTab.length;
                //remove "" from headers if present
                const cleanHeadersTab = headersTab.slice(1).map(h => h.replace(/^"(.*)"$/, '$1').trim());


                // check if the file is likely empty or just a header row (min 2 columns expected: ID + 1 value)
                if (numCols < 2) {
                    loadErrorText("FC file appears empty or incorrectly formatted. Please ensure it has at least one Gene ID column and one data column.");
                    if (constraintContainer) constraintContainer.style.display = 'none';
                    return;
                }

                // first column is the row indices
                const numDataCols = numCols - 1;
                numCVColumns = numDataCols; // update global variable for use in form submission
                
                // display constraints inputs
                createConstraintSelectors(numDataCols, cleanHeadersTab); 
            };
            
            reader.readAsText(fcFile);
        });
    }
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
        // constraints vector handling
        const fcFile = document.querySelector('input[name="fc_file"]').files[0];
        
        if (fcFile) {
            constraintsVector = getAndValidateConstraints(numCVColumns);
            if (!constraintsVector) {
                throw new Error("Please fix the constraint vector issues and try again.");
            } else {
                formData.append('constraints_vector', JSON.stringify(constraintsVector));
                // reset constraint vector
                document.getElementById('fcConstraintContainer').style.display = 'none';
            }


        }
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
        alert("No network displayed to clear!");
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

// add listener to close button for preview modal
if (previewCloseBtn) {
    previewCloseBtn.addEventListener('click', () => {
        if (previewModal) {
            previewModal.style.display = 'none';
            modalBackdrop.style.display = 'none';
        }
    });
}

// add preview button listeners
document.querySelectorAll('.preview-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const fileInputName = btn.getAttribute('data-file');
        const fileInput = document.querySelector(`input[name="${fileInputName}"]`);
        
        if (!fileInput.files[0]) {
            alert('Please select a file first');
            return;
        }
        
        const file = fileInput.files[0];
        const reader = new FileReader();
        
        reader.onload = (event) => {
            const content = event.target.result;
            const lines = content.split('\n');
            const preview = lines.slice(0, 100).join('\n'); // Show first 100 lines
            
            previewTitle.textContent = `Preview: ${file.name}`;
            previewContent.value = preview + (lines.length > 100 ? '\n\n... (showing first 100 lines)' : '');
            previewModal.style.display = 'block';
            modalBackdrop.style.display = 'block';
        };
        
        reader.readAsText(file);
    });
});

// add custom file button listeners
document.querySelectorAll('.file-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const fileInputName = btn.getAttribute('data-for');
        const fileInput = document.querySelector(`input[name="${fileInputName}"]`);
        fileInput.click();
    });
});