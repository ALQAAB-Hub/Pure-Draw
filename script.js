// Fast Offline Drawing App
document.addEventListener('DOMContentLoaded', function() {
    // Canvas setup
    const canvas = document.getElementById('drawing-canvas');
    const ctx = canvas.getContext('2d');
    const textEditor = document.getElementById('text-editor');
    const textEditorContainer = document.getElementById('text-editor-container');
    
    // App state
    let state = {
        tool: 'select',
        isDrawing: false,
        isPanning: false,
        isTextEditing: false,
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        offsetX: 0,
        offsetY: 0,
        scale: 1,
        strokeColor: '#000000',
        fillColor: '#ffffff',
        strokeWidth: 3,
        selectedObject: null,
        objects: [],
        history: [],
        historyIndex: -1,
        darkCanvas: false,
        isSpacePressed: false,
        // Performance optimization
        needsRedraw: true,
        lastRenderTime: 0,
        renderInterval: 16, // ~60fps
        drawingPoints: []
    };
    
    // Initialize canvas size
    function resizeCanvas() {
        const container = document.getElementById('canvas-container');
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
        state.needsRedraw = true;
    }
    
    // Initialize app
    function init() {
        resizeCanvas();
        loadFromLocalStorage();
        setupEventListeners();
        setupUIControls();
        requestAnimationFrame(renderLoop);
        updateUI();
        
        window.addEventListener('resize', resizeCanvas);
        
        // Setup autosave
        setInterval(() => {
            saveToLocalStorage();
        }, 3000);
    }
    
    // Game loop for rendering (optimized)
    function renderLoop(timestamp) {
        if (state.needsRedraw || timestamp - state.lastRenderTime > state.renderInterval) {
            draw();
            state.lastRenderTime = timestamp;
            state.needsRedraw = false;
        }
        requestAnimationFrame(renderLoop);
    }
    
    // Setup event listeners
    function setupEventListeners() {
        canvas.addEventListener('mousedown', handleMouseDown);
        canvas.addEventListener('mousemove', handleMouseMove);
        canvas.addEventListener('mouseup', handleMouseUp);
        canvas.addEventListener('wheel', handleMouseWheel);
        
        canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
        canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
        canvas.addEventListener('touchend', handleTouchEnd);
        
        textEditor.addEventListener('input', handleTextInput);
        textEditor.addEventListener('keydown', handleTextKeydown);
        textEditor.addEventListener('blur', finishTextEditing);
        
        // Keyboard shortcuts
        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('keyup', handleKeyUp);
    }
    
    // Setup UI controls
    function setupUIControls() {
        // Tool buttons
        document.querySelectorAll('.tool-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const tool = this.getAttribute('data-tool');
                setTool(tool);
            });
        });
        
        // Color pickers
        document.getElementById('stroke-color').addEventListener('change', function() {
            state.strokeColor = this.value;
            if (state.selectedObject) {
                state.selectedObject.strokeColor = this.value;
                saveState();
                state.needsRedraw = true;
            }
        });
        
        document.getElementById('fill-color').addEventListener('change', function() {
            state.fillColor = this.value;
            if (state.selectedObject) {
                state.selectedObject.fillColor = this.value;
                saveState();
                state.needsRedraw = true;
            }
        });
        
        // Stroke width
        const strokeWidthSlider = document.getElementById('stroke-width');
        const strokeWidthValue = document.getElementById('stroke-width-value');
        
        strokeWidthSlider.addEventListener('input', function() {
            state.strokeWidth = parseInt(this.value);
            strokeWidthValue.textContent = this.value + 'px';
            
            if (state.selectedObject) {
                state.selectedObject.strokeWidth = state.strokeWidth;
                saveState();
                state.needsRedraw = true;
            }
        });
        
        // Action buttons
        document.getElementById('undo-btn').addEventListener('click', undo);
        document.getElementById('redo-btn').addEventListener('click', redo);
        document.getElementById('toggle-background').addEventListener('click', toggleBackground);
        document.getElementById('save-png').addEventListener('click', saveAsPNG);
    }
    
    // Handle keyboard events
    function handleKeyDown(e) {
        // Space for pan
        if (e.code === 'Space' && !state.isTextEditing) {
            e.preventDefault();
            state.isSpacePressed = true;
            setTool('pan');
        }
        
        // Tool shortcuts
        if (!state.isTextEditing && !e.ctrlKey && !e.metaKey) {
            switch(e.key.toLowerCase()) {
                case 'v': setTool('select'); break;
                case 'h': setTool('pan'); break;
                case 'p': setTool('pencil'); break;
                case 'e': setTool('eraser'); break;
                case 'r': setTool('rectangle'); break;
                case 'c': setTool('circle'); break;
                case 'l': setTool('line'); break;
                case 'a': setTool('arrow'); break;
                case 't': setTool('text'); break;
            }
        }
        
        // Ctrl shortcuts
        if (e.ctrlKey || e.metaKey) {
            switch(e.key.toLowerCase()) {
                case 'z':
                    e.preventDefault();
                    undo();
                    break;
                case 'y':
                    e.preventDefault();
                    redo();
                    break;
                case 's':
                    e.preventDefault();
                    saveAsPNG();
                    break;
                case '=':
                case '+':
                    e.preventDefault();
                    zoom(1.2);
                    break;
                case '-':
                    e.preventDefault();
                    zoom(0.8);
                    break;
                case '0':
                    e.preventDefault();
                    resetView();
                    break;
                case 'd':
                    e.preventDefault();
                    if (state.selectedObject) duplicateObject(state.selectedObject);
                    break;
            }
        }
        
        // Delete key
        if (e.key === 'Delete' && state.selectedObject) {
            deleteSelectedObject();
        }
        
        // Escape key
        if (e.key === 'Escape') {
            if (state.isTextEditing) {
                cancelTextEditing();
            } else {
                state.selectedObject = null;
                state.needsRedraw = true;
            }
        }
    }
    
    function handleKeyUp(e) {
        if (e.code === 'Space') {
            state.isSpacePressed = false;
            if (state.tool === 'pan') {
                setTool('select');
            }
        }
    }
    
    // Set current tool
    function setTool(tool) {
        state.tool = tool;
        
        // Update UI
        document.querySelectorAll('.tool-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-tool') === tool);
        });
        
        // Update cursor
        updateCursor();
        updateUI();
    }
    
    // Update cursor
    function updateCursor() {
        switch(state.tool) {
            case 'select': canvas.style.cursor = 'default'; break;
            case 'pan': canvas.style.cursor = 'grab'; break;
            case 'pencil': canvas.style.cursor = 'crosshair'; break;
            case 'eraser': canvas.style.cursor = 'cell'; break;
            case 'rectangle': canvas.style.cursor = 'crosshair'; break;
            case 'circle': canvas.style.cursor = 'crosshair'; break;
            case 'line': canvas.style.cursor = 'crosshair'; break;
            case 'arrow': canvas.style.cursor = 'crosshair'; break;
            case 'text': canvas.style.cursor = 'text'; break;
        }
    }
    
    // Update UI
    function updateUI() {
        const toolNames = {
            select: 'Select', pan: 'Pan', pencil: 'Pencil', eraser: 'Eraser',
            rectangle: 'Rectangle', circle: 'Circle', line: 'Line', 
            arrow: 'Arrow', text: 'Text'
        };
        
        document.getElementById('current-tool').textContent = toolNames[state.tool];
        document.getElementById('zoom-level').textContent = Math.round(state.scale * 100) + '%';
    }
    
    // Convert screen to canvas coordinates
    function screenToCanvas(x, y) {
        return {
            x: (x - state.offsetX) / state.scale,
            y: (y - state.offsetY) / state.scale
        };
    }
    
    // Convert canvas to screen coordinates
    function canvasToScreen(x, y) {
        return {
            x: x * state.scale + state.offsetX,
            y: y * state.scale + state.offsetY
        };
    }
    
    // Handle mouse down
    function handleMouseDown(e) {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const canvasPos = screenToCanvas(x, y);
        state.startX = canvasPos.x;
        state.startY = canvasPos.y;
        state.lastX = x;
        state.lastY = y;
        
        if (state.tool === 'text') {
            // If clicking existing text, edit it
            const textObj = getObjectAtPosition(canvasPos.x, canvasPos.y);
            if (textObj && textObj.type === 'text') {
                startTextEditing(textObj);
            } else {
                // Create new text
                createNewObject('text', canvasPos.x, canvasPos.y);
                startTextEditing(state.selectedObject);
            }
            return;
        }
        
        if (state.tool === 'pan') {
            state.isPanning = true;
            canvas.style.cursor = 'grabbing';
            return;
        }
        
        if (state.tool === 'select') {
            state.selectedObject = getObjectAtPosition(canvasPos.x, canvasPos.y);
            if (state.selectedObject) {
                state.isDrawing = true; // For moving
            }
            state.needsRedraw = true;
            return;
        }
        
        // Start drawing
        state.isDrawing = true;
        createNewObject(state.tool, canvasPos.x, canvasPos.y);
        state.needsRedraw = true;
    }
    
    // Handle mouse move (OPTIMIZED)
    function handleMouseMove(e) {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const canvasPos = screenToCanvas(x, y);
        
        // Update mouse position
        document.getElementById('mouse-position').textContent = 
            Math.round(canvasPos.x) + ', ' + Math.round(canvasPos.y);
        
        if (state.isDrawing && state.selectedObject) {
            const deltaX = canvasPos.x - state.startX;
            const deltaY = canvasPos.y - state.startY;
            
            switch(state.tool) {
                case 'select':
                    // Move selected object
                    moveObject(state.selectedObject, deltaX, deltaY);
                    state.startX = canvasPos.x;
                    state.startY = canvasPos.y;
                    break;
                    
                case 'pencil':
                case 'eraser':
                    // Add point for freehand (optimized)
                    state.selectedObject.points.push({x: canvasPos.x, y: canvasPos.y});
                    // Draw immediately for smoothness
                    drawCurrentStroke();
                    return; // Skip full redraw
                    
                case 'rectangle':
                case 'circle':
                case 'line':
                case 'arrow':
                    updateShapeDimensions(canvasPos.x, canvasPos.y);
                    break;
            }
            
            state.needsRedraw = true;
        } else if (state.isPanning) {
            // Pan
            const deltaX = x - state.lastX;
            const deltaY = y - state.lastY;
            
            state.offsetX += deltaX;
            state.offsetY += deltaY;
            
            state.lastX = x;
            state.lastY = y;
            
            state.needsRedraw = true;
        }
    }
    
    // Draw current stroke immediately (for smooth drawing)
    function drawCurrentStroke() {
        if (!state.selectedObject || state.selectedObject.type !== 'pencil') return;
        
        const points = state.selectedObject.points;
        if (points.length < 2) return;
        
        ctx.save();
        ctx.translate(state.offsetX, state.offsetY);
        ctx.scale(state.scale, state.scale);
        
        ctx.beginPath();
        ctx.moveTo(points[points.length - 2].x, points[points.length - 2].y);
        ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
        
        ctx.strokeStyle = state.selectedObject.strokeColor;
        ctx.lineWidth = state.selectedObject.strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        
        ctx.restore();
    }
    
    // Handle mouse up
    function handleMouseUp(e) {
        e.preventDefault();
        
        if (state.isDrawing || state.isPanning) {
            state.isDrawing = false;
            state.isPanning = false;
            
            if (state.tool !== 'select' || (state.selectedObject && state.tool === 'select')) {
                saveState();
            }
            
            updateCursor();
            state.needsRedraw = true;
        }
    }
    
    // Handle mouse wheel
    function handleMouseWheel(e) {
        e.preventDefault();
        
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        const newScale = state.scale * zoomFactor;
        
        if (newScale >= 0.1 && newScale <= 5) {
            state.offsetX = x - (x - state.offsetX) * (newScale / state.scale);
            state.offsetY = y - (y - state.offsetY) * (newScale / state.scale);
            state.scale = newScale;
            
            state.needsRedraw = true;
            updateUI();
        }
    }
    
    // Touch events
    function handleTouchStart(e) {
        e.preventDefault();
        if (e.touches.length === 1) {
            const touch = e.touches[0];
            const rect = canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;
            
            const canvasPos = screenToCanvas(x, y);
            state.startX = canvasPos.x;
            state.startY = canvasPos.y;
            state.lastX = x;
            state.lastY = y;
            
            if (state.tool === 'pan') {
                state.isPanning = true;
            } else {
                state.isDrawing = true;
                createNewObject(state.tool, canvasPos.x, canvasPos.y);
            }
        }
    }
    
    function handleTouchMove(e) {
        e.preventDefault();
        if (e.touches.length === 1) {
            const touch = e.touches[0];
            const rect = canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;
            
            if (state.isPanning) {
                const deltaX = x - state.lastX;
                const deltaY = y - state.lastY;
                
                state.offsetX += deltaX;
                state.offsetY += deltaY;
                
                state.lastX = x;
                state.lastY = y;
                
                state.needsRedraw = true;
            } else if (state.isDrawing && state.selectedObject) {
                const canvasPos = screenToCanvas(x, y);
                
                if (state.tool === 'pencil' || state.tool === 'eraser') {
                    state.selectedObject.points.push({x: canvasPos.x, y: canvasPos.y});
                    drawCurrentStroke();
                } else {
                    updateShapeDimensions(canvasPos.x, canvasPos.y);
                    state.needsRedraw = true;
                }
            }
        }
    }
    
    function handleTouchEnd(e) {
        e.preventDefault();
        if (state.isDrawing || state.isPanning) {
            state.isDrawing = false;
            state.isPanning = false;
            saveState();
            state.needsRedraw = true;
        }
    }
    
    // Create new object
    function createNewObject(type, x, y) {
        const newObject = {
            id: Date.now() + Math.random(),
            type: type,
            x: x,
            y: y,
            x1: x,
            y1: y,
            x2: x,
            y2: y,
            width: 0,
            height: 0,
            strokeColor: state.strokeColor,
            fillColor: type === 'pencil' || type === 'line' ? 'none' : state.fillColor,
            strokeWidth: state.strokeWidth,
            points: type === 'pencil' || type === 'eraser' ? [{x, y}] : [],
            text: type === 'text' ? 'Text' : '',
            fontSize: 16,
            fontFamily: 'Arial'
        };
        
        state.objects.push(newObject);
        state.selectedObject = newObject;
    }
    
    // Get object at position
    function getObjectAtPosition(x, y) {
        for (let i = state.objects.length - 1; i >= 0; i--) {
            const obj = state.objects[i];
            
            switch(obj.type) {
                case 'rectangle':
                    if (x >= obj.x && x <= obj.x + obj.width &&
                        y >= obj.y && y <= obj.y + obj.height) {
                        return obj;
                    }
                    break;
                    
                case 'circle':
                    const centerX = obj.x + obj.width / 2;
                    const centerY = obj.y + obj.height / 2;
                    const radiusX = obj.width / 2;
                    const radiusY = obj.height / 2;
                    
                    const normalizedX = (x - centerX) / radiusX;
                    const normalizedY = (y - centerY) / radiusY;
                    
                    if (normalizedX * normalizedX + normalizedY * normalizedY <= 1) {
                        return obj;
                    }
                    break;
                    
                case 'line':
                case 'arrow':
                    const tolerance = 10 / state.scale;
                    const distance = pointToLineDistance(x, y, obj.x1, obj.y1, obj.x2, obj.y2);
                    if (distance <= tolerance) {
                        return obj;
                    }
                    break;
                    
                case 'text':
                    const textWidth = (obj.text.length || 4) * obj.fontSize * 0.6;
                    const textHeight = obj.fontSize * 1.2;
                    if (x >= obj.x && x <= obj.x + textWidth &&
                        y >= obj.y - textHeight && y <= obj.y) {
                        return obj;
                    }
                    break;
                    
                case 'pencil':
                case 'eraser':
                    for (let j = 0; j < obj.points.length; j++) {
                        const point = obj.points[j];
                        const distance = Math.sqrt(Math.pow(x - point.x, 2) + Math.pow(y - point.y, 2));
                        if (distance <= 10 / state.scale) {
                            return obj;
                        }
                    }
                    break;
            }
        }
        
        return null;
    }
    
    // Move object
    function moveObject(obj, deltaX, deltaY) {
        switch(obj.type) {
            case 'rectangle':
            case 'circle':
            case 'text':
                obj.x += deltaX;
                obj.y += deltaY;
                break;
                
            case 'line':
            case 'arrow':
                obj.x1 += deltaX;
                obj.y1 += deltaY;
                obj.x2 += deltaX;
                obj.y2 += deltaY;
                break;
                
            case 'pencil':
            case 'eraser':
                for (let i = 0; i < obj.points.length; i++) {
                    obj.points[i].x += deltaX;
                    obj.points[i].y += deltaY;
                }
                break;
        }
    }
    
    // Update shape dimensions
    function updateShapeDimensions(x, y) {
        if (!state.selectedObject) return;
        
        const obj = state.selectedObject;
        
        switch(obj.type) {
            case 'rectangle':
            case 'circle':
                obj.width = Math.abs(x - obj.x);
                obj.height = Math.abs(y - obj.y);
                break;
                
            case 'line':
            case 'arrow':
                obj.x2 = x;
                obj.y2 = y;
                obj.x = Math.min(obj.x1, obj.x2);
                obj.y = Math.min(obj.y1, obj.y2);
                obj.width = Math.abs(obj.x2 - obj.x1);
                obj.height = Math.abs(obj.y2 - obj.y1);
                break;
        }
    }
    
    // Point to line distance
    function pointToLineDistance(px, py, x1, y1, x2, y2) {
        const A = px - x1;
        const B = py - y1;
        const C = x2 - x1;
        const D = y2 - y1;
        
        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        let param = -1;
        
        if (lenSq !== 0) param = dot / lenSq;
        
        let xx, yy;
        
        if (param < 0) {
            xx = x1;
            yy = y1;
        } else if (param > 1) {
            xx = x2;
            yy = y2;
        } else {
            xx = x1 + param * C;
            yy = y1 + param * D;
        }
        
        const dx = px - xx;
        const dy = py - yy;
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    // Start text editing (FIXED)
    function startTextEditing(textObject) {
        state.isTextEditing = true;
        state.selectedObject = textObject;
        
        // Position editor
        const screenPos = canvasToScreen(textObject.x, textObject.y - textObject.fontSize);
        textEditorContainer.style.left = screenPos.x + 'px';
        textEditorContainer.style.top = screenPos.y + 'px';
        textEditorContainer.style.display = 'block';
        
        // Set text
        textEditor.value = textObject.text;
        textEditor.style.fontSize = textObject.fontSize + 'px';
        textEditor.style.fontFamily = textObject.fontFamily;
        textEditor.style.color = textObject.strokeColor;
        
        // Focus and select
        textEditor.focus();
        textEditor.select();
    }
    
    // Handle text input
    function handleTextInput() {
        if (state.selectedObject && state.selectedObject.type === 'text') {
            state.selectedObject.text = textEditor.value;
            state.needsRedraw = true;
        }
    }
    
    // Handle text keydown (FIXED - Enter doesn't disappear)
    function handleTextKeydown(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            finishTextEditing();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelTextEditing();
        }
        // Allow Shift+Enter for new line
    }
    
    // Finish text editing (FIXED)
    function finishTextEditing() {
        if (state.selectedObject && state.selectedObject.type === 'text') {
            state.selectedObject.text = textEditor.value;
            textEditorContainer.style.display = 'none';
            state.isTextEditing = false;
            saveState();
            state.needsRedraw = true;
        }
    }
    
    // Cancel text editing
    function cancelTextEditing() {
        // If new text object with default text, remove it
        if (state.selectedObject && state.selectedObject.type === 'text' && 
            state.selectedObject.text === 'Text') {
            const index = state.objects.indexOf(state.selectedObject);
            if (index !== -1) {
                state.objects.splice(index, 1);
            }
        }
        
        textEditorContainer.style.display = 'none';
        state.isTextEditing = false;
        state.selectedObject = null;
        state.needsRedraw = true;
    }
    
    // Delete selected object
    function deleteSelectedObject() {
        if (!state.selectedObject) return;
        
        const index = state.objects.indexOf(state.selectedObject);
        if (index !== -1) {
            state.objects.splice(index, 1);
            state.selectedObject = null;
            saveState();
            state.needsRedraw = true;
        }
    }
    
    // Duplicate object
    function duplicateObject(obj) {
        const duplicate = JSON.parse(JSON.stringify(obj));
        duplicate.id = Date.now() + Math.random();
        duplicate.x += 20;
        duplicate.y += 20;
        
        if (duplicate.type === 'line' || duplicate.type === 'arrow') {
            duplicate.x1 += 20;
            duplicate.y1 += 20;
            duplicate.x2 += 20;
            duplicate.y2 += 20;
        } else if (duplicate.type === 'pencil' || duplicate.type === 'eraser') {
            duplicate.points = duplicate.points.map(point => ({
                x: point.x + 20,
                y: point.y + 20
            }));
        }
        
        state.objects.push(duplicate);
        state.selectedObject = duplicate;
        saveState();
        state.needsRedraw = true;
    }
    
    // Draw everything (OPTIMIZED)
    function draw() {
        // Clear canvas
        if (state.darkCanvas) {
            ctx.fillStyle = '#1a1a1a';
        } else {
            ctx.fillStyle = '#ffffff';
        }
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.save();
        ctx.translate(state.offsetX, state.offsetY);
        ctx.scale(state.scale, state.scale);
        
        // Draw all objects
        state.objects.forEach(obj => {
            drawObject(obj);
        });
        
        // Draw selection indicator
        if (state.selectedObject && !state.isTextEditing) {
            drawSelectionIndicator(state.selectedObject);
        }
        
        ctx.restore();
    }
    
    // Draw single object
    function drawObject(obj) {
        ctx.strokeStyle = obj.strokeColor;
        ctx.fillStyle = obj.fillColor;
        ctx.lineWidth = obj.strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        switch(obj.type) {
            case 'rectangle':
                ctx.beginPath();
                ctx.rect(obj.x, obj.y, obj.width, obj.height);
                if (obj.fillColor !== 'none') ctx.fill();
                ctx.stroke();
                break;
                
            case 'circle':
                ctx.beginPath();
                const centerX = obj.x + obj.width / 2;
                const centerY = obj.y + obj.height / 2;
                const radiusX = obj.width / 2;
                const radiusY = obj.height / 2;
                ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
                if (obj.fillColor !== 'none') ctx.fill();
                ctx.stroke();
                break;
                
            case 'line':
                ctx.beginPath();
                ctx.moveTo(obj.x1, obj.y1);
                ctx.lineTo(obj.x2, obj.y2);
                ctx.stroke();
                break;
                
            case 'arrow':
                ctx.beginPath();
                ctx.moveTo(obj.x1, obj.y1);
                ctx.lineTo(obj.x2, obj.y2);
                ctx.stroke();
                drawArrowhead(obj.x1, obj.y1, obj.x2, obj.y2);
                break;
                
            case 'text':
                if (obj.text) {
                    ctx.font = `${obj.fontSize}px ${obj.fontFamily}`;
                    ctx.fillStyle = obj.strokeColor;
                    ctx.fillText(obj.text, obj.x, obj.y);
                }
                break;
                
            case 'pencil':
            case 'eraser':
                if (obj.points.length > 1) {
                    ctx.beginPath();
                    ctx.moveTo(obj.points[0].x, obj.points[0].y);
                    
                    // Optimize: draw fewer points for performance
                    const step = Math.max(1, Math.floor(obj.points.length / 100));
                    for (let i = 1; i < obj.points.length; i += step) {
                        ctx.lineTo(obj.points[i].x, obj.points[i].y);
                    }
                    
                    ctx.strokeStyle = obj.type === 'eraser' ? 
                        (state.darkCanvas ? '#1a1a1a' : '#ffffff') : 
                        obj.strokeColor;
                    ctx.stroke();
                }
                break;
        }
    }
    
    // Draw arrowhead
    function drawArrowhead(x1, y1, x2, y2) {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLength = 15;
        
        ctx.save();
        ctx.translate(x2, y2);
        ctx.rotate(angle);
        
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-headLength, -headLength/2);
        ctx.lineTo(-headLength, headLength/2);
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
        
        ctx.restore();
    }
    
    // Draw selection indicator
    function drawSelectionIndicator(obj) {
        ctx.save();
        ctx.strokeStyle = '#2196f3';
        ctx.fillStyle = 'rgba(33, 150, 243, 0.1)';
        ctx.lineWidth = 2 / state.scale;
        ctx.setLineDash([5 / state.scale, 5 / state.scale]);
        
        switch(obj.type) {
            case 'rectangle':
                ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);
                break;
                
            case 'circle':
                ctx.beginPath();
                const centerX = obj.x + obj.width / 2;
                const centerY = obj.y + obj.height / 2;
                ctx.ellipse(centerX, centerY, obj.width/2, obj.height/2, 0, 0, Math.PI * 2);
                ctx.stroke();
                break;
                
            case 'line':
            case 'arrow':
                const minX = Math.min(obj.x1, obj.x2);
                const minY = Math.min(obj.y1, obj.y2);
                const width = Math.abs(obj.x2 - obj.x1);
                const height = Math.abs(obj.y2 - obj.y1);
                ctx.strokeRect(minX, minY, width, height);
                break;
                
            case 'text':
                const textWidth = (obj.text.length || 4) * obj.fontSize * 0.6;
                const textHeight = obj.fontSize * 1.2;
                ctx.strokeRect(obj.x, obj.y - textHeight, textWidth, textHeight);
                break;
                
            case 'pencil':
            case 'eraser':
                if (obj.points.length > 0) {
                    let minX = obj.points[0].x;
                    let minY = obj.points[0].y;
                    let maxX = obj.points[0].x;
                    let maxY = obj.points[0].y;
                    
                    for (let i = 1; i < obj.points.length; i++) {
                        const point = obj.points[i];
                        minX = Math.min(minX, point.x);
                        minY = Math.min(minY, point.y);
                        maxX = Math.max(maxX, point.x);
                        maxY = Math.max(maxY, point.y);
                    }
                    
                    const padding = 5;
                    ctx.strokeRect(minX - padding, minY - padding, 
                                 maxX - minX + 2*padding, maxY - minY + 2*padding);
                }
                break;
        }
        
        ctx.restore();
    }
    
    // Zoom
    function zoom(factor) {
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        
        const newScale = state.scale * factor;
        if (newScale >= 0.1 && newScale <= 5) {
            state.offsetX = centerX - (centerX - state.offsetX) * (newScale / state.scale);
            state.offsetY = centerY - (centerY - state.offsetY) * (newScale / state.scale);
            state.scale = newScale;
            
            state.needsRedraw = true;
            updateUI();
        }
    }
    
    // Reset view
    function resetView() {
        state.offsetX = 0;
        state.offsetY = 0;
        state.scale = 1;
        state.needsRedraw = true;
        updateUI();
    }
    
    // Toggle background
    function toggleBackground() {
        state.darkCanvas = !state.darkCanvas;
        canvas.classList.toggle('dark', state.darkCanvas);
        state.needsRedraw = true;
    }
    
    // Save state to history
    function saveState() {
        if (state.historyIndex < state.history.length - 1) {
            state.history = state.history.slice(0, state.historyIndex + 1);
        }
        
        state.history.push(JSON.parse(JSON.stringify(state.objects)));
        state.historyIndex++;
        
        if (state.history.length > 50) {
            state.history.shift();
            state.historyIndex--;
        }
    }
    
    // Undo
    function undo() {
        if (state.historyIndex > 0) {
            state.historyIndex--;
            state.objects = JSON.parse(JSON.stringify(state.history[state.historyIndex]));
            state.selectedObject = null;
            state.needsRedraw = true;
        }
    }
    
    // Redo
    function redo() {
        if (state.historyIndex < state.history.length - 1) {
            state.historyIndex++;
            state.objects = JSON.parse(JSON.stringify(state.history[state.historyIndex]));
            state.selectedObject = null;
            state.needsRedraw = true;
        }
    }
    
    // Save to localStorage
    function saveToLocalStorage() {
        const saveData = {
            objects: state.objects,
            offsetX: state.offsetX,
            offsetY: state.offsetY,
            scale: state.scale,
            strokeColor: state.strokeColor,
            fillColor: state.fillColor,
            strokeWidth: state.strokeWidth,
            darkCanvas: state.darkCanvas
        };
        
        localStorage.setItem('fast-drawing-app', JSON.stringify(saveData));
    }
    
    // Load from localStorage
    function loadFromLocalStorage() {
        const savedData = localStorage.getItem('fast-drawing-app');
        
        if (savedData) {
            try {
                const parsedData = JSON.parse(savedData);
                state.objects = parsedData.objects || [];
                state.offsetX = parsedData.offsetX || 0;
                state.offsetY = parsedData.offsetY || 0;
                state.scale = parsedData.scale || 1;
                state.strokeColor = parsedData.strokeColor || '#000000';
                state.fillColor = parsedData.fillColor || '#ffffff';
                state.strokeWidth = parsedData.strokeWidth || 3;
                state.darkCanvas = parsedData.darkCanvas || false;
                
                // Apply dark canvas
                if (state.darkCanvas) {
                    canvas.classList.add('dark');
                }
                
                // Initialize history
                state.history = [JSON.parse(JSON.stringify(state.objects))];
                state.historyIndex = 0;
            } catch (e) {
                console.error('Failed to load saved drawing:', e);
            }
        }
    }
    
    // Save as PNG
    function saveAsPNG() {
        const tempCanvas = document.createElement('canvas');
        const tempCtx = tempCanvas.getContext('2d');
        
        // Calculate bounds
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        
        state.objects.forEach(obj => {
            switch(obj.type) {
                case 'rectangle':
                    minX = Math.min(minX, obj.x);
                    minY = Math.min(minY, obj.y);
                    maxX = Math.max(maxX, obj.x + obj.width);
                    maxY = Math.max(maxY, obj.y + obj.height);
                    break;
                    
                case 'circle':
                    minX = Math.min(minX, obj.x);
                    minY = Math.min(minY, obj.y);
                    maxX = Math.max(maxX, obj.x + obj.width);
                    maxY = Math.max(maxY, obj.y + obj.height);
                    break;
                    
                case 'line':
                case 'arrow':
                    minX = Math.min(minX, obj.x1, obj.x2);
                    minY = Math.min(minY, obj.y1, obj.y2);
                    maxX = Math.max(maxX, obj.x1, obj.x2);
                    maxY = Math.max(maxY, obj.y1, obj.y2);
                    break;
                    
                case 'text':
                    minX = Math.min(minX, obj.x);
                    minY = Math.min(minY, obj.y - obj.fontSize * 1.2);
                    maxX = Math.max(maxX, obj.x + (obj.text.length || 4) * obj.fontSize * 0.6);
                    maxY = Math.max(maxY, obj.y);
                    break;
                    
                case 'pencil':
                case 'eraser':
                    obj.points.forEach(point => {
                        minX = Math.min(minX, point.x);
                        minY = Math.min(minY, point.y);
                        maxX = Math.max(maxX, point.x);
                        maxY = Math.max(maxY, point.y);
                    });
                    break;
            }
        });
        
        // Add padding
        const padding = 20;
        minX -= padding;
        minY -= padding;
        maxX += padding;
        maxY += padding;
        
        const width = maxX - minX;
        const height = maxY - minY;
        
        tempCanvas.width = width;
        tempCanvas.height = height;
        
        // Draw background
        tempCtx.fillStyle = state.darkCanvas ? '#1a1a1a' : '#ffffff';
        tempCtx.fillRect(0, 0, width, height);
        
        // Draw all objects
        state.objects.forEach(obj => {
            const adjustedObj = JSON.parse(JSON.stringify(obj));
            
            // Adjust coordinates
            switch(adjustedObj.type) {
                case 'rectangle':
                case 'circle':
                case 'text':
                    adjustedObj.x -= minX;
                    adjustedObj.y -= minY;
                    break;
                    
                case 'line':
                case 'arrow':
                    adjustedObj.x1 -= minX;
                    adjustedObj.y1 -= minY;
                    adjustedObj.x2 -= minX;
                    adjustedObj.y2 -= minY;
                    break;
                    
                case 'pencil':
                case 'eraser':
                    adjustedObj.points.forEach(point => {
                        point.x -= minX;
                        point.y -= minY;
                    });
                    break;
            }
            
            // Draw object
            const originalCtx = ctx;
            ctx = tempCtx;
            drawObject(adjustedObj);
            ctx = originalCtx;
        });
        
        // Download
        const link = document.createElement('a');
        link.download = 'drawing-' + new Date().toISOString().slice(0, 10) + '.png';
        link.href = tempCanvas.toDataURL('image/png');
        link.click();
    }
    
    // Initialize app
    init();
});