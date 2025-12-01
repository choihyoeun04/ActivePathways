//FUNCTIONS


//function to load successful session text
function loadSuccessText() {
    statusBox.textContent = "Graph loaded successfully! ";
    statusBox.className = "success";

    setTimeout(() => { statusBox.textContent = ""; }, 1000);
}

// function to reset file input fields
function resetFileInputs() {
  const fileInputs = document.querySelectorAll('input[type="file"]');
  fileInputs.forEach(input => {
    input.value = '';
  });
}

// function to set up slider and bubble interactions
function setupSlider(sliderId, bubbleId) {
    const slider = document.getElementById(sliderId);
    const bubble = document.getElementById(bubbleId);

    // show bubble on mousedown
    slider.addEventListener('mousedown', (e) => {
        bubble.style.display = 'block';
    });
    // show bubble on touchstart
    slider.addEventListener('touchstart', (e) => {
        bubble.style.display = 'block';
    });
    // show bubble on keydown
    slider.addEventListener('keydown', (e) => {
        bubble.style.display = 'block';
    });

    // hide bubble when mouse is released
    document.addEventListener('mouseup', () => {
        bubble.style.display = 'none';
    });
    document.addEventListener('touchend', () => {
        bubble.style.display = 'none';
    });

    // hide bubble on keyup
    document.addEventListener('keyup', () => {
        bubble.style.display = 'none';
    });

    // initialize bubble position
    setBubblePosition(slider, bubble);
}

//function to set bubble position and value
function setBubblePosition(slider, bubble) {
    const val = parseFloat(slider.value);
    bubble.textContent = val.toFixed(3);

    const min = parseFloat(slider.min);
    const max = parseFloat(slider.max);
    const percent = ((val - min) / (max - min)) * 100;
    bubble.style.left = `calc(${percent}% + (${8 - percent * 0.15}px))`;
}


// function to filter nodes based on p-value threshold (remove/add approach)
function filterNodesByThreshold(threshold) {
    if (!cy || allNodes.length == 0) {
        console.log('Cannot filter nodes: cy =', !!cy, 'allNodes =', allNodes);
        return;
    }
    
    // get current edge threshold
    const edgeThreshold = parseFloat(edgeThresholdInput.value) || 0.375;
    
    // filter nodes based on p-value threshold
    const filteredNodes = allNodes.filter(node => 
        node.data.pval <= threshold
    );
    
    // get set of node IDs that should be visible
    const visibleNodeIds = new Set(filteredNodes.map(n => n.data.id));
    
    // filter edges: must meet edge threshold AND both nodes must be visible
    const filteredEdges = allEdges.filter(edge => {
        const meetsEdgeThreshold = edge.data.similarity_coefficient >= edgeThreshold;
        const sourceExists = visibleNodeIds.has(edge.data.source);
        const targetExists = visibleNodeIds.has(edge.data.target);
        return meetsEdgeThreshold && sourceExists && targetExists;
    });
    
    // update Cytoscape with filtered nodes and edges
    cy.batch(() => {
        // remove all current elements 
        cy.elements().remove();
        
        // add filtered nodes
        cy.add(filteredNodes);
        
        // add filtered edges
        cy.add(filteredEdges);
    });
    
    // update edge styles
    updateEdgeStyles(edgeThreshold);
    
    // run layout to position nodes properly (no animation)
    const layoutConfig = { 
        ...(currentLayoutConfig || { name: 'cose', padding: 20 }),
        animate: false  // disable animation to prevent glitches
    };
    const layout = cy.layout(layoutConfig);
    
    layout.run();
    cy.fit();

}

// function to filter edges based on current threshold (remove/add approach)
function filterEdgesByThreshold(threshold) {
    if (!cy || allEdges.length == 0) {
        console.log('Cannot filter edges: cy =', !!cy, 'allEdges.length =', allEdges.length);
        return;
    }
    
    // get current node threshold
    const nodeThreshold = parseFloat(nodeThresholdInput.value) || 1.0;
    
    // get currently visible nodes (those that meet node threshold)
    const visibleNodeIds = new Set(
        cy.nodes()
            .filter(node => node.data('pval') <= nodeThreshold)
            .map(node => node.id())
    );
    
    // filter edges: must meet edge threshold AND both nodes must be visible
    const filteredEdges = allEdges.filter(edge => {
        const meetsEdgeThreshold = edge.data.similarity_coefficient >= threshold;
        const sourceExists = visibleNodeIds.has(edge.data.source);
        const targetExists = visibleNodeIds.has(edge.data.target);
        return meetsEdgeThreshold && sourceExists && targetExists;
    });
    
    // update Cytoscape with filtered edges
    cy.batch(() => {
        // remove all current edges
        cy.edges().remove();
        
        // add filtered edges
        cy.add(filteredEdges);
    });
    
    // update edge styles to reflect new threshold
    updateEdgeStyles(threshold);
    
    // run layout to reposition nodes (edges affect node positions, no animation)
    const layoutConfig = { 
        ...(currentLayoutConfig || { name: 'cose', padding: 20 }),
        animate: false  // disable animation to prevent glitches
    };
    const layout = cy.layout(layoutConfig);
    
    layout.run();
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


// function to update node styles based on pie chart and label visibility
function updateNodeStyles() {
    const style = cy.style();

    // update all nodes with both pie chart and label visibility
    cy.batch(() => {
        cy.nodes().forEach(node => {
            const nodeStyle = {};
            
            // handle pie chart display
            if (showPie) {
                const data = node.data();
                nodeStyle['pie-size'] = '100%';
                nodeStyle['pie-start-angle'] = '270deg';

                let i = 1;
                while (data[`pie-${i}-background-color`]) {
                    nodeStyle[`pie-${i}-background-color`] = data[`pie-${i}-background-color`];
                    nodeStyle[`pie-${i}-background-size`] = data[`pie-${i}-background-size`];
                    i++;
                }
            } else {
                nodeStyle['pie-size'] = 0;
            }
            
            // handle label visibility
            if (hideLabels) {
                node.data('displayed_label', '');
                nodeStyle['label'] = '';
            } else {
                const originalLabel = node.data('label') || '';
                node.data('displayed_label', originalLabel);
                nodeStyle['label'] = originalLabel;
            }

            // apply the computed style to the node
            node.style(nodeStyle);
        });
    });

    style.update();
}

// function to update pie chart legend
function updatePieLegend() {
    const pieLegend = document.getElementById('pieLegend');
    if (!pieLegend || !cy) return;
    
    if (showPie) {
        // get legend data from the first node's subgroupData
        const firstNode = cy.nodes().first();
        if (!firstNode) return;
        
        const subgroupData = firstNode.data('subgroupData');
        if (!subgroupData) return;
        
        // build legend HTML from subgroupData
        let legendHTML = '';
        
        // parse the instruct field to get attributes and colors
        const instruct = subgroupData.instruct;
        if (instruct) {
            // extract attribute list and color list from instruct string
            const attributeMatch = instruct.match(/attributelist="([^"]+)"/);
            const colorMatch = instruct.match(/colorlist="([^"]+)"/);
            
            if (attributeMatch && colorMatch) {
                const attributes = attributeMatch[1].split(',');
                const colors = colorMatch[1].split(',');
                
                // create legend items
                attributes.forEach((attribute, index) => {
                    if (colors[index]) {
                        legendHTML += `
                            <div class="pie-legend-item">
                                <div class="pie-legend-color" style="background-color: ${colors[index]}"></div>
                                <div class="pie-legend-label">${attribute}</div>
                            </div>
                        `;
                    }
                });
            }
        }
        
        pieLegend.innerHTML = legendHTML;
        pieLegend.style.display = 'block';
    } else {
        pieLegend.style.display = 'none';
    }
}

// helper function to create pie toggle
function createPieToggle() {
    if (!document.getElementById('pieToggle')) {
        const pieToggleContainer = document.createElement('label');
        pieToggleContainer.innerHTML = `<input type="checkbox" id="pieToggle"> Pie Chart Display`;
        
        const runButton = form.querySelector('button[type="submit"]');
        runButton.insertAdjacentElement('beforebegin', pieToggleContainer);

        document.getElementById('pieToggle').addEventListener('change', (e) => {
            if (!cy) return;
            showPie = e.target.checked;
            updateNodeStyles();
            updatePieLegend();
        });
    }
}

// helper function to create hide labels toggle
function createHideLabelsToggle() {
    if (!document.getElementById('hideLabelsToggle')) {
        const hideLabelsContainer = document.createElement('div');
        hideLabelsContainer.className = 'hide-labels-container';
        hideLabelsContainer.innerHTML = `<label><input type="checkbox" id="hideLabelsToggle"> Hide Labels`;
        
        const rightColumn = document.querySelector('.right-column');
        rightColumn.append(hideLabelsContainer);

        document.getElementById('hideLabelsToggle').addEventListener('change', (e) => {
            if (!cy) return;
            hideLabels = e.target.checked;
            updateNodeStyles();
        });
    }
}

// helper function to create pie legend
function createPieLegend() {
    if (!document.getElementById('pieLegend')) {
        const pieLegend = document.createElement('div');
        pieLegend.id = 'pieLegend';
        pieLegend.className = 'pie-legend';
        pieLegend.innerHTML = '';
        
        const cyContainer = document.querySelector('.cy-container');
        cyContainer.appendChild(pieLegend);
    }
}

// helper function to remove all toggles and legends
function removeAllTogglesAndLegends() {
    const existingToggle = document.getElementById('pieToggle');
    if (existingToggle) existingToggle.parentElement.remove();
    
    const existingPieLegend = document.getElementById('pieLegend');
    if (existingPieLegend) existingPieLegend.remove();
    
    const existingHideLabelsToggle = document.getElementById('hideLabelsToggle');
    if (existingHideLabelsToggle) existingHideLabelsToggle.closest('.hide-labels-container').remove();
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
                statusBox.textContent = `Error loading session: ${error.message} `;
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

// helper function to enable/disable sliders and buttons based on graph state
function updateSliderState() {
    const hasGraph = cy && cy.nodes().length > 0;
    
    // handle edge threshold slider
    if (edgeThresholdInput) {
        edgeThresholdInput.disabled = !hasGraph;
        const edgeContainer = edgeThresholdInput.closest('.slider-container');
        let edgeOverlay = edgeContainer?.querySelector('.slider-overlay');
        
        if (!hasGraph) {
            // create overlay if it doesn't exist
            if (!edgeOverlay && edgeContainer) {
                edgeOverlay = document.createElement('div');
                edgeOverlay.className = 'slider-overlay';
                edgeContainer.style.position = 'relative';
                edgeContainer.appendChild(edgeOverlay);
                
                edgeOverlay.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    alert("Can't adjust edge cutoff when no network is loaded.");
                });
            }
            // update overlay position and size to match slider
            if (edgeOverlay && edgeThresholdInput) {
                const sliderRect = edgeThresholdInput.getBoundingClientRect();
                const containerRect = edgeContainer.getBoundingClientRect();
                edgeOverlay.style.position = 'absolute';
                edgeOverlay.style.top = (sliderRect.top - containerRect.top) + 'px';
                edgeOverlay.style.left = '0';
                edgeOverlay.style.width = '100%';
                edgeOverlay.style.height = sliderRect.height + 'px';
                edgeOverlay.style.cursor = 'pointer';
                edgeOverlay.style.zIndex = '10';
                edgeOverlay.style.display = 'block';
            }
        } else {
            // hide overlay when enabled
            if (edgeOverlay) edgeOverlay.style.display = 'none';
        }
    }
    
    // handle node threshold slider
    if (nodeThresholdInput) {
        nodeThresholdInput.disabled = !hasGraph;
        const nodeContainer = nodeThresholdInput.closest('.slider-container');
        let nodeOverlay = nodeContainer?.querySelector('.slider-overlay');
        
        if (!hasGraph) {
            // create overlay if it doesn't exist
            if (!nodeOverlay && nodeContainer) {
                nodeOverlay = document.createElement('div');
                nodeOverlay.className = 'slider-overlay';
                nodeContainer.style.position = 'relative';
                nodeContainer.appendChild(nodeOverlay);
                
                nodeOverlay.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    alert("Can't adjust node cutoff when no network is loaded.");
                });
            }
            // update overlay position and size to match slider
            if (nodeOverlay && nodeThresholdInput) {
                const sliderRect = nodeThresholdInput.getBoundingClientRect();
                const containerRect = nodeContainer.getBoundingClientRect();
                nodeOverlay.style.position = 'absolute';
                nodeOverlay.style.top = (sliderRect.top - containerRect.top) + 'px';
                nodeOverlay.style.left = '0';
                nodeOverlay.style.width = '100%';
                nodeOverlay.style.height = sliderRect.height + 'px';
                nodeOverlay.style.cursor = 'pointer';
                nodeOverlay.style.zIndex = '10';
                nodeOverlay.style.display = 'block';
            }
        } else {
            // hide overlay when enabled
            if (nodeOverlay) nodeOverlay.style.display = 'none';
        }
    }
    
    // update button states
    const saveSessionBtn = document.getElementById('saveSession');
    if (saveSessionBtn) {
        saveSessionBtn.disabled = !hasGraph;
    }
}

// helper function to clear current session
function clearCurrentSession() {
    // clear current graph
    if (cy) {
        cy.destroy();
        cy = null;
    }
    cyDiv.innerHTML = "";
    
    removeAllTogglesAndLegends();
    
    // reset state
    showPie = false;
    hideLabels = false;
    currentLayoutConfig = null;
    allEdges = [];
    allNodes = [];
    
    // disable sliders when no graph is loaded
    updateSliderState();
    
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
        
        // restore all edges and nodes for threshold filtering
        if (sessionData.allEdges) {
            allEdges = sessionData.allEdges;
        } else {
            // extract from saved elements if not saved in allEdges
            allEdges = sessionData.elements.edges || [];
        }
        
        if (sessionData.allNodes) {
            allNodes = sessionData.allNodes;
        } else {
            // extract from saved elements if not saved in allNodes
            allNodes = sessionData.elements.nodes || [];
        }
       
        // apply current thresholds to the saved data
        const nodeThreshold = parseFloat(nodeThresholdInput.value) || 1.0;
        
        // filter nodes and edges based on current thresholds
        const filteredNodes = allNodes.filter(node => node.data.pval <= nodeThreshold);
        const visibleNodeIds = new Set(filteredNodes.map(n => n.data.id));
        
        const edgeThreshold = parseFloat(edgeThresholdInput.value) || 0.375;
        const filteredEdges = allEdges.filter(edge => {
            const meetsEdgeThreshold = edge.data.similarity_coefficient >= edgeThreshold;
            const sourceExists = visibleNodeIds.has(edge.data.source);
            const targetExists = visibleNodeIds.has(edge.data.target);
            return meetsEdgeThreshold && sourceExists && targetExists;
        });
        
        // create Cytoscape graph with filtered data
        cy = cytoscape({
            container: cyDiv,
            elements: {
                nodes: filteredNodes,
                edges: filteredEdges
            },
            style: sessionData.style,
            layout: sessionData.layout,
            minZoom: 0.1,
            maxZoom: 5
        });
        
        cy.resize();
        
        // run layout and reveal after it completes 
        const layout = cy.layout({ ...(sessionData.layout || { name: 'cose', padding: 20 }), animate: false });

        layout.run();
        
        // initialize displayed_label data for all nodes
        cy.nodes().forEach(node => {
            const originalLabel = node.data('label') || '';
            node.data('displayed_label', originalLabel);
        });
        
        // add tap event handlers for debugging console logs
        cy.on('tap', 'edge', (e) => {
            const edge = e.target;
            console.log('similarity_coefficient:', edge.data('similarity_coefficient'));
            console.log('cutoff threshold:', parseFloat(edgeThresholdInput.value));
        });

        cy.on('tap', 'node', (e) => {
            const node = e.target;
            console.log('subgroupData:', node.data('subgroupData'));
            console.log('-log10(pvalue)_max:', node.data('log10_pval'));
            console.log('gs_size:', node.data('gs_size'));
        });
        
        // recreate all toggles and legends
        createPieToggle();
        createPieLegend();
        createHideLabelsToggle();
        
        // enable sliders now that graph is loaded
        updateSliderState();
        
        // apply current pie chart state
        updateNodeStyles();
        
        loadSuccessText();


    } catch (error) {
        console.error('Error restoring session:', error);
        statusBox.textContent = `Error restoring session: ${error.message}`;
        statusBox.className = "error";
        // disable sliders on error
        updateSliderState();
    }
}

// function to handle network PDF export 
async function exportNetwork() {
    if (!cy || cy.nodes().length === 0) {
        alert("Please upload a network before attempting to export as a PDF.");
        return;
    }

    // generate a timestamped default filename
    const now = new Date();
    const timestamp = now.toISOString().slice(0, 19).replace(/:/g, '-');
    const filename = `activePathways_network_${timestamp}.pdf`;
            
    statusBox.innerHTML = `Generating PDF<span class="loading-dots"><span class="dot">.</span><span class="dot">.</span><span class="dot">.</span></span>`;
    statusBox.className = "";

    try {
        // check if jsPDF library is loaded
        if (!window.jspdf || !window.jspdf.jsPDF) {
            throw new Error('jsPDF library is not loaded. Please refresh the page and try again.');
        }
        
        // export Cytoscape graph as PNG
        const pngData = cy.png({ 
            output: 'base64uri',
            full: true,
            scale: 2, // higher scale for better quality
            bg: 'white'
        });
        
        // create PDF using jsPDF with standard page size
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({
            orientation: 'landscape', // default to landscape for network visualizations
            unit: 'mm',
            format: 'a4'
        });
        
        // get PDF page dimensions
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        
        // calculate image dimensions to fit the page with margins
        const margin = 10; // 10mm margin on all sides
        const maxWidth = pdfWidth - (2 * margin);
        const maxHeight = pdfHeight - (2 * margin);
        
        // load the image to get its actual dimensions
        const img = new Image();
        img.src = pngData;
        
        await new Promise((resolve, reject) => {
            img.onload = () => {
                try {
                    // calculate scaling to fit within margins while maintaining aspect ratio
                    const imgAspectRatio = img.width / img.height;
                    const maxAspectRatio = maxWidth / maxHeight;
                    
                    let imgWidth, imgHeight;
                    if (imgAspectRatio > maxAspectRatio) {
                        // image is wider, fit to width
                        imgWidth = maxWidth;
                        imgHeight = maxWidth / imgAspectRatio;
                    } else {
                        // image is taller, fit to height
                        imgHeight = maxHeight;
                        imgWidth = maxHeight * imgAspectRatio;
                    }
                    
                    // center the image
                    const x = (pdfWidth - imgWidth) / 2;
                    const y = (pdfHeight - imgHeight) / 2;
                    
                    pdf.addImage(pngData, 'PNG', x, y, imgWidth, imgHeight);
                    
                    // save the PDF
                    pdf.save(filename);
                    
                    statusBox.textContent = `PDF exported successfully!`;
                    statusBox.className = "success";
                    setTimeout(() => {
                        statusBox.textContent = "";
                        statusBox.className = "";
                    }, 2000);
                    
                    resolve();
                } catch (error) {
                    reject(error);
                }
            };
            img.onerror = () => reject(new Error('Failed to load image'));
        });

    } catch (error) {
        console.error("Export Error:", error);
        statusBox.textContent = `Export Failed: ${error.message}`;
        statusBox.className = "error";
    }
}
