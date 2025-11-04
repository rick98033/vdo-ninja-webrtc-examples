(() => {
    // Publisher globals
    let vdo = null;
    let localStream = null;
    let isPublishing = false;
    let currentRoom = null;

    // Canvas cropping globals
    let croppedCanvas = null;
    let canvasCtx = null;
    let animationFrame = null;
    let showCropPreview = true;
    let uniformCrop = 250;
    let lastLoggedUniformCrop = -1;
    let publishCroppedStream = true;
    let croppedMediaStream = null;
    let isRenderingForPublish = false;
    let statsInterval = null;
    let fallbackRenderTimer = null;

    // DOM elements
    const roomIdInput = document.getElementById('roomId');
    const connectBtn = document.getElementById('connectBtn');
    const stopBtn = document.getElementById('stopBtn');
    const localVideo = document.getElementById('localVideo');
    const connectionStatus = document.getElementById('connectionStatus');

    // Crop control elements
    const uniformCropInput = document.getElementById('uniformCrop');
    const toggleCropBtn = document.getElementById('toggleCropPreview');
    const publishCroppedToggle = document.getElementById('publishCroppedToggle');

    // Stats elements (legacy)
    const viewerCount = document.getElementById('viewerCount');
    const bitrateDisplay = document.getElementById('bitrate');
    const qualityDisplay = document.getElementById('quality');

    // Title stats elements
    const viewerCountTitle = document.getElementById('viewerCountTitle');
    const bitrateTitle = document.getElementById('bitrateTitle');
    const qualityTitle = document.getElementById('qualityTitle');
    const cropPreviewText = document.getElementById('cropPreviewText');

    // Logging function
    function log(message) {
        const timestamp = new Date().toLocaleTimeString();
        const logElement = document.getElementById('log');
        logElement.textContent += `[${timestamp}] ${message}\n`;
        logElement.scrollTop = logElement.scrollHeight;
        console.log(message);
    }

    function updateStatus(message, type = 'info') {
        connectionStatus.textContent = message;
        connectionStatus.className = `status ${type}`;
        log(message);
    }

    function clearLog() {
        document.getElementById('log').textContent = '';
    }

    // Initialize canvas for cropping
    function initializeCanvas() {
        log('🎨 Initializing canvas for SBS cropping...');

        // Browser compatibility logging
        const userAgent = navigator.userAgent;
        log(`🔍 Browser: ${userAgent}`);
        log(`🔍 Canvas support: ${!!document.createElement('canvas').getContext}`);
        log(`🔍 RequestAnimationFrame support: ${!!window.requestAnimationFrame}`);

        croppedCanvas = document.getElementById('croppedCanvas');
        if (!croppedCanvas) {
            log('✗ Canvas element not found!');
            return false;
        }

        try {
            canvasCtx = croppedCanvas.getContext('2d', {
                alpha: false,
                desynchronized: true,
                willReadFrequently: false
            });
        } catch (e) {
            log('⚠️ Failed to get optimized canvas context, trying basic context');
            canvasCtx = croppedCanvas.getContext('2d');
        }

        if (!canvasCtx) {
            log('✗ Failed to get canvas 2D context!');
            return false;
        }

        // Test canvas functionality
        try {
            canvasCtx.fillStyle = '#ff0000';
            canvasCtx.fillRect(0, 0, 10, 10);
            const testData = canvasCtx.getImageData(0, 0, 1, 1);
            log(`🔍 Canvas test successful: ${testData.data[0] > 0 ? 'PASS' : 'FAIL'}`);
        } catch (e) {
            log(`⚠️ Canvas test failed: ${e.message}`);
        }

        log('✓ Canvas initialized successfully');
        return true;
    }

    // Update crop values from input fields
    function updateUniformCrop() {
        const oldUniformCrop = uniformCrop;
        uniformCrop = Math.max(0, parseInt(uniformCropInput.value) || 250);

        if (oldUniformCrop !== uniformCrop) {
            log(`🔧 Uniform crop updated: ${uniformCrop}px (applied to all sides)`);
            if (localVideo.videoWidth) {
                const halfWidth = localVideo.videoWidth / 2;
                if (uniformCrop * 2 >= halfWidth) {
                    log(`⚠️ Warning: Uniform crop (${uniformCrop * 2}px total horizontal) approaches half width (${halfWidth}px)`);
                }
            }
            logCropImpact();
        }
    }

    function logCropImpact() {
        // Log crop impact on video dimensions if video is loaded
        if (localVideo.videoWidth && localVideo.videoHeight) {
            const originalWidth = localVideo.videoWidth;
            const originalHeight = localVideo.videoHeight;
            const halfWidth = originalWidth / 2;

            // Calculate cropped dimensions using uniform crop
            const totalVerticalCrop = uniformCrop * 2; // top + bottom
            const totalHorizontalCrop = uniformCrop * 2; // left + right per half
            const croppedHeight = originalHeight - totalVerticalCrop;
            const croppedWidth = originalWidth - (totalHorizontalCrop * 2); // Both halves get same horizontal crop

            // Calculate reduction percentages
            const verticalReduction = (totalVerticalCrop / originalHeight * 100).toFixed(1);
            const horizontalReduction = (totalHorizontalCrop * 2 / originalWidth * 100).toFixed(1);

            log(`📐 Total crop impact: ${originalWidth}x${originalHeight} → ${croppedWidth}x${croppedHeight}`);
            log(`📊 Reductions: ${verticalReduction}% vertical, ${horizontalReduction}% horizontal`);
        }
    }

    // Toggle crop preview
    function toggleCropPreview() {
        showCropPreview = !showCropPreview;

        if (showCropPreview) {
            log('👁️ Crop preview enabled');
            toggleCropBtn.textContent = '👁️ Hide Preview';
            croppedCanvas.style.display = 'block';
            if (cropPreviewText) cropPreviewText.style.display = 'block';
            startCanvasRendering();
        } else {
            log('👁️ Crop preview disabled');
            toggleCropBtn.textContent = '👁️ Preview Crop';
            croppedCanvas.style.display = 'none';
            if (cropPreviewText) cropPreviewText.style.display = 'none';
            stopCanvasRendering();
            lastLoggedUniformCrop = -1; // Reset for next time
        }
    }

    // Start canvas rendering loop
    function startCanvasRendering() {
        if (!localVideo.videoWidth || !localVideo.videoHeight) {
            log('⚠️ Video not ready yet; will retry on next frame');
        }

        log(`🎬 Starting canvas rendering loop`);

        function renderFrame() {
            // Always keep looping if preview or publishing is active
            if (!showCropPreview && !isRenderingForPublish) {
                log('🛑 Stopping canvas loop – neither preview nor publishing active');
                return;
            }

            // Use the shared render function
            const renderSuccess = renderCanvasFrame();

            if (renderSuccess) {
                // Log crop application (only when crop values change)
                const sourceWidth = localVideo.videoWidth;
                const sourceHeight = localVideo.videoHeight;
                const halfWidth = sourceWidth / 2;
                const croppedHeight = sourceHeight - (uniformCrop * 2);
                const croppedHalfWidth = halfWidth - (uniformCrop * 2);
                const croppedWidth = croppedHalfWidth * 2;

                if (uniformCrop !== lastLoggedUniformCrop && uniformCrop > 0) {
                    log(`✂️ Applying uniform crop: ${uniformCrop}px on all sides`);
                    log(`   Vertical: ${uniformCrop}px top + ${uniformCrop}px bottom = ${uniformCrop * 2}px total`);
                    log(`   Horizontal: ${uniformCrop}px left + ${uniformCrop}px right = ${uniformCrop * 2}px per half`);
                    log(`📏 Result: ${sourceWidth}x${sourceHeight} → ${croppedWidth}x${croppedHeight} (${croppedHalfWidth}x${croppedHeight} per half)`);
                    lastLoggedUniformCrop = uniformCrop;
                }
            }

            animationFrame = requestAnimationFrame(renderFrame);
        }

        // Start fallback timer for background rendering (when requestAnimationFrame is throttled)
        if (!fallbackRenderTimer) {
            let renderCount = 0;
            const isLinux = navigator.userAgent.includes('Linux');
            const interval = isLinux ? 16 : 33; // More aggressive for Linux

            function fallbackRender() {
                if ((showCropPreview || isRenderingForPublish) && localVideo.videoWidth > 0) {
                    const success = renderCanvasFrame();
                    renderCount++;

                    // Log every 60 frames for Linux, 30 for others
                    const logInterval = isLinux ? 60 : 30;
                    if (renderCount % logInterval === 0) {
                        log(`🔄 Fallback render #${renderCount} - success: ${success}, video time: ${localVideo.currentTime.toFixed(2)}s`);
                    }
                }

                // Use setTimeout for more reliable timing on Linux
                if (fallbackRenderTimer !== null) {
                    fallbackRenderTimer = setTimeout(fallbackRender, interval);
                }
            }

            fallbackRenderTimer = setTimeout(fallbackRender, interval);
            log(`🔄 Started fallback rendering (${interval}ms interval) for ${isLinux ? 'Linux' : 'other'} compatibility`);
        }

        renderFrame();
    }

    // Stop canvas rendering
    function stopCanvasRendering() {
        if (animationFrame) {
            cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }

        // Only stop the fallback timer if both preview and publishing are off
        if (!showCropPreview && !isRenderingForPublish) {
            if (fallbackRenderTimer) {
                clearTimeout(fallbackRenderTimer);
                fallbackRenderTimer = null;
                log('🛑 Canvas rendering loop and fallback timer stopped');
            }
        }
    }

    // Render single frame to canvas immediately
    function renderCanvasFrame() {
        if (!localVideo.videoWidth || !localVideo.videoHeight) {
            return false;
        }

        // Check if video is actually playing
        if (localVideo.paused || localVideo.ended) {
            return false;
        }

        const sourceWidth = localVideo.videoWidth;
        const sourceHeight = localVideo.videoHeight;
        const halfWidth = sourceWidth / 2;
        const croppedHeight = sourceHeight - (uniformCrop * 2);
        const croppedHalfWidth = halfWidth - (uniformCrop * 2);
        const finalWidth = croppedHalfWidth * 2;
        const finalHeight = croppedHeight;

        if (finalWidth <= 0 || finalHeight <= 0) {
            return false;
        }

        try {
            // Set canvas to correct size
            croppedCanvas.width = Math.max(1, finalWidth);
            croppedCanvas.height = Math.max(1, finalHeight);

            // Clear and render canvas content immediately
            canvasCtx.clearRect(0, 0, croppedCanvas.width, croppedCanvas.height);

            // Force context state for Ubuntu compatibility
            canvasCtx.imageSmoothingEnabled = true;
            canvasCtx.imageSmoothingQuality = 'high';

            // Draw left half
            canvasCtx.drawImage(
                localVideo,
                uniformCrop, uniformCrop, croppedHalfWidth, croppedHeight,  // source
                0, 0, croppedHalfWidth, croppedHeight                       // dest
            );

            // Draw right half
            canvasCtx.drawImage(
                localVideo,
                halfWidth + uniformCrop, uniformCrop, croppedHalfWidth, croppedHeight,  // source
                croppedHalfWidth, 0, croppedHalfWidth, croppedHeight                    // dest
            );

            return true;
        } catch (error) {
            log(`❌ Canvas render error: ${error.message}`);
            return false;
        }
    }

    // Create cropped MediaStream from canvas
    function createCroppedMediaStream() {
        if (!croppedCanvas || !localStream) {
            log('❌ Cannot create cropped stream - canvas or source stream not available');
            return null;
        }

        try {
            // Ensure video is ready
            if (!localVideo.videoWidth || !localVideo.videoHeight || localVideo.readyState < 2) {
                log('❌ Video not ready for canvas capture - waiting for metadata or sufficient data');
                return null;
            }

            log(`🔍 Video source: ${localVideo.videoWidth}x${localVideo.videoHeight}, ready: ${localVideo.readyState}`);

            // Render initial frame immediately to ensure canvas has content
            const renderSuccess = renderCanvasFrame();
            if (!renderSuccess) {
                log('❌ Failed to render initial canvas frame');
                return null;
            }

            log(`✅ Initial canvas render complete: ${croppedCanvas.width}x${croppedCanvas.height}`);

            // Quick validation that canvas has content
            try {
                const testData = canvasCtx.getImageData(0, 0, 1, 1);
                if (testData.data.every(byte => byte === 0)) {
                    log('⚠️ Canvas appears to be empty, but proceeding with stream creation');
                }
            } catch (e) {
                log('⚠️ Cannot validate canvas content, but proceeding with stream creation');
            }

            // Get video stream from canvas with consistent frame rate
            const videoStream = croppedCanvas.captureStream(30); // 30 FPS
            log(`🎥 Canvas stream created with ${videoStream.getVideoTracks().length} video tracks`);

            // Get audio tracks from original stream
            const audioTracks = localStream.getAudioTracks();
            log(`🔊 Original stream has ${audioTracks.length} audio tracks`);

            // Combine video from canvas with audio from original stream
            const combinedStream = new MediaStream();

            // Add canvas video tracks
            videoStream.getVideoTracks().forEach(track => {
                combinedStream.addTrack(track);
                log(`📹 Added video track: ${track.id}, enabled: ${track.enabled}, readyState: ${track.readyState}`);
            });

            // Add original audio tracks
            audioTracks.forEach(track => {
                combinedStream.addTrack(track);
                log(`🔊 Added audio track: ${track.id}, enabled: ${track.enabled}, readyState: ${track.readyState}`);
            });

            log(`✅ Created cropped MediaStream with ${combinedStream.getVideoTracks().length} video tracks and ${combinedStream.getAudioTracks().length} audio tracks`);
            return combinedStream;

        } catch (error) {
            log(`❌ Error creating cropped MediaStream: ${error.message}`);
            return null;
        }
    }

    // Toggle publishing cropped stream
    function togglePublishCropped() {
        publishCroppedStream = publishCroppedToggle.checked;

        if (publishCroppedStream) {
            log('📤 Enabled: Will publish cropped stream when streaming starts');
            if (isPublishing) {
                log('⚠️ Already publishing - stop and restart to apply cropped stream');
            }
        } else {
            log('📤 Disabled: Will publish original stream');
            if (isPublishing) {
                log('⚠️ Already publishing - stop and restart to apply original stream');
            }
        }
    }

    // Get video constraints based on quality selection
    function getVideoConstraints() {
        const quality = document.getElementById('videoQuality').value;
        const frameRate = parseInt(document.getElementById('frameRate').value);

        const constraints = {
            audio: true,
            video: {
                frameRate: frameRate,
                facingMode: 'user'
            }
        };

        switch (quality) {
            case 'vr':
                constraints.video.width = 3840;  // Total SBS width (1920 per eye)
                constraints.video.height = 1920; // Square aspect per eye
                break;
        }

        return constraints;
    }

    // Initialize camera
    async function initializeCamera() {
        try {
            log('Requesting camera access...');
            const constraints = getVideoConstraints();
            localStream = await navigator.mediaDevices.getUserMedia(constraints);

            localVideo.srcObject = localStream;
            log(`✓ Camera initialized: ${constraints.video.width}x${constraints.video.height} @ ${constraints.video.frameRate}fps`);
            const qualityText = `${constraints.video.width}x${constraints.video.height}`;
            if (qualityDisplay) qualityDisplay.textContent = qualityText;
            if (qualityTitle) qualityTitle.textContent = qualityText;

            // Initialize canvas when video metadata is loaded
            localVideo.onloadedmetadata = () => {
                log(`📐 Video metadata loaded - Actual size: ${localVideo.videoWidth}x${localVideo.videoHeight}`);
                initializeCanvas();

                // Start canvas rendering if preview is enabled
                if (showCropPreview) {
                    log('🎬 Auto-starting crop preview since it is enabled by default');
                    startCanvasRendering();
                }
            };

            return true;
        } catch (error) {
            log('✗ Camera access failed: ' + error.message);
            updateStatus('✗ Camera access failed: ' + error.message, 'error');
            return false;
        }
    }

    // Initialize screen share
    async function initializeScreenShare() {
        try {
            log('Requesting screen share access...');
            localStream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: true
            });

            localVideo.srcObject = localStream;
            log('✓ Screen share initialized');
            if (qualityDisplay) qualityDisplay.textContent = 'Screen';
            if (qualityTitle) qualityTitle.textContent = 'Screen';

            // Initialize canvas when video metadata is loaded
            localVideo.onloadedmetadata = () => {
                log(`📐 Screen share metadata loaded - Size: ${localVideo.videoWidth}x${localVideo.videoHeight}`);
                initializeCanvas();

                // Start canvas rendering if preview is enabled
                if (showCropPreview) {
                    log('🎬 Auto-starting crop preview since it is enabled by default');
                    startCanvasRendering();
                }
            };

            return true;
        } catch (error) {
            log('✗ Screen share access failed: ' + error.message);
            updateStatus('✗ Screen share access failed: ' + error.message, 'error');
            return false;
        }
    }

    // Main publisher initialization
    async function initializePublisher() {
        try {
            const roomId = roomIdInput.value.trim();
            if (!roomId) {
                updateStatus('Please enter a room ID', 'error');
                return;
            }

            updateStatus('Initializing publisher...', 'info');
            connectBtn.disabled = true;

            // Initialize camera if not already done
            if (!localStream) {
                const cameraSuccess = await initializeCamera();
                if (!cameraSuccess) {
                    connectBtn.disabled = false;
                    return;
                }
            }

            // Initialize SDK
            log('Creating VDO.ninja SDK instance...');
            vdo = new VDONinjaSDK();

            // Set up event listeners
            vdo.addEventListener('connected', () => {
                log('✓ Connected to VDO.ninja servers');
                updateStatus('✓ Connected to VDO.ninja', 'success');
            });

            vdo.addEventListener('disconnected', () => {
                log('✗ Disconnected from VDO.ninja servers');
                updateStatus('✗ Disconnected from VDO.ninja', 'warning');
            });

            vdo.addEventListener('viewAdded', (event) => {
                log('✓ New viewer joined: ' + JSON.stringify(event.detail));
                updateViewerCount();
            });

            vdo.addEventListener('viewRemoved', (event) => {
                log('✗ Viewer left: ' + JSON.stringify(event.detail));
                updateViewerCount();
            });

            vdo.addEventListener('peerConnected', (event) => {
                log('✓ Peer connected: ' + JSON.stringify(event.detail));
            });

            vdo.addEventListener('peerDisconnected', (event) => {
                log('✗ Peer disconnected: ' + JSON.stringify(event.detail));
            });

            vdo.addEventListener('error', (event) => {
                log('✗ SDK Error: ' + JSON.stringify(event.detail));
                updateStatus('✗ SDK Error occurred', 'error');
            });

            // Connect to VDO.ninja
            log('Connecting to VDO.ninja servers...');
            await vdo.connect();

            // Join room
            log(`Joining room: ${roomId}`);
            await vdo.joinRoom({ room: roomId });
            currentRoom = roomId;

            // Determine which stream to publish
            let streamToPublish = localStream;
            let streamType = 'original';

            if (publishCroppedStream) {
                if (croppedCanvas && localVideo.videoWidth > 0 && localVideo.readyState >= 2) {
                    // Enable continuous rendering for publishing
                    isRenderingForPublish = true;
                    log('🎬 Enabled continuous canvas rendering for stream publishing');

                    // Ensure canvas rendering is active for stream capture
                    if (!showCropPreview) {
                        log('🔄 Crop preview not active, starting canvas rendering for stream capture...');
                        startCanvasRendering();
                    }

                    // Wait longer to ensure canvas has rendered multiple frames for stable capture
                    await new Promise(resolve => setTimeout(resolve, 200));

                    croppedMediaStream = createCroppedMediaStream();
                    if (croppedMediaStream) {
                        streamToPublish = croppedMediaStream;
                        streamType = 'cropped';
                        log('🎬 Using cropped stream for publishing with continuous rendering');
                    } else {
                        log('⚠️ Failed to create cropped stream, falling back to original');
                        streamType = 'original (fallback)';
                        isRenderingForPublish = false;
                    }
                } else {
                    log('⚠️ Cropped stream enabled but canvas/video not ready, using original stream');
                    log(`   Video ready state: ${localVideo.readyState}, dimensions: ${localVideo.videoWidth}x${localVideo.videoHeight}`);
                    streamType = 'original (not ready)';
                }
            }

            // Publish the stream with high quality settings
            log(`Publishing ${streamType} video stream with high quality...`);
            const streamId = await vdo.publish(streamToPublish, {
                streamID: roomId, // Use room name as stream ID for simplicity
                bitrate: 5000,    // High bitrate (5 Mbps)
                quality: 2,       // High quality
                maxbitrate: 8000, // Max bitrate cap
                resolution: 2000  // High resolution setting
            });
            log(`HIGH QUALITY ${streamType} stream published with ID: ${streamId}`);

            // Success!
            isPublishing = true;
            stopBtn.disabled = false;
            updateStatus(`✓ Publishing to room: ${roomId}`, 'success');

            // Start stats monitoring
            startStatsMonitoring();

        } catch (error) {
            log('✗ Publisher initialization failed: ' + error.message);
            updateStatus('✗ Failed to start publishing: ' + error.message, 'error');
            connectBtn.disabled = false;
        }
    }

    // Stop publishing
    async function stopPublishing() {
        try {
            log('Stopping publisher...');
            stopBtn.disabled = true;

            if (vdo) {
                await vdo.disconnect();
                vdo = null;
            }

            if (localStream) {
                localStream.getTracks().forEach(track => track.stop());
                localStream = null;
                localVideo.srcObject = null;
            }

            if (croppedMediaStream) {
                croppedMediaStream.getTracks().forEach(track => track.stop());
                croppedMediaStream = null;
                log('🗑️ Cleaned up cropped MediaStream');
            }

            // Disable rendering for publishing
            if (isRenderingForPublish) {
                isRenderingForPublish = false;
                log('🛑 Disabled continuous canvas rendering');
                stopCanvasRendering(); // This will now properly stop if preview is also off
            }

            // Stop stats monitoring
            stopStatsMonitoring();

            isPublishing = false;
            currentRoom = null;
            connectBtn.disabled = false;

            // Reset stats
            if (viewerCount) viewerCount.textContent = '0';
            if (bitrateDisplay) bitrateDisplay.textContent = '0';
            if (qualityDisplay) qualityDisplay.textContent = '-';
            if (viewerCountTitle) viewerCountTitle.textContent = '0';
            if (bitrateTitle) bitrateTitle.textContent = '0';
            if (qualityTitle) qualityTitle.textContent = '-';

            updateStatus('Publisher stopped', 'info');
            log('✓ Publisher stopped successfully');

        } catch (error) {
            log('✗ Error stopping publisher: ' + error.message);
            stopBtn.disabled = false;
        }
    }

    // Switch to camera
    async function switchToCamera() {
        if (isPublishing) {
            log('Cannot switch source while publishing. Stop first.');
            return;
        }

        if (localStream) {
            localStream.getTracks().forEach(track => track.stop());
        }

        await initializeCamera();
    }

    // Switch to screen share
    async function switchToScreen() {
        if (isPublishing) {
            log('Cannot switch source while publishing. Stop first.');
            return;
        }

        if (localStream) {
            localStream.getTracks().forEach(track => track.stop());
        }

        await initializeScreenShare();
    }

    // Send test message
    function sendTestMessage() {
        if (vdo && isPublishing) {
            const message = {
                type: 'test',
                message: 'Hello from publisher!',
                timestamp: new Date().toISOString()
            };

            vdo.sendData(message);
            log('✓ Test message sent: ' + JSON.stringify(message));
        } else {
            log('✗ Cannot send message - not publishing');
        }
    }

    // Update viewer count
    function updateViewerCount() {
        if (vdo && vdo.viewers) {
            const count = Object.keys(vdo.viewers).length;
            if (viewerCount) viewerCount.textContent = count;
            if (viewerCountTitle) viewerCountTitle.textContent = count;
        }
    }

    // Start monitoring stats
    function startStatsMonitoring() {
        // Clear existing interval if any
        if (statsInterval) {
            clearInterval(statsInterval);
        }

        statsInterval = setInterval(() => {
            if (isPublishing && vdo) {
                updateViewerCount();

                // Mock bitrate for now - would need WebRTC stats API for real values
                const mockBitrate = Math.floor(2000 + Math.random() * 1000);
                if (bitrateDisplay) bitrateDisplay.textContent = mockBitrate;
                if (bitrateTitle) bitrateTitle.textContent = mockBitrate;
            }
        }, 2000);
    }

    // Stop monitoring stats
    function stopStatsMonitoring() {
        if (statsInterval) {
            clearInterval(statsInterval);
            statsInterval = null;
        }
    }

    // Make functions global for HTML onclick handlers
    window.initializePublisher = initializePublisher;
    window.stopPublishing = stopPublishing;
    window.switchToCamera = switchToCamera;
    window.switchToScreen = switchToScreen;
    window.sendTestMessage = sendTestMessage;
    window.clearLog = clearLog;
    window.toggleCropPreview = toggleCropPreview;
    window.togglePublishCropped = togglePublishCropped;

    // Initialize camera on page load
    async function initializeOnLoad() {
        log('Publisher ready. Initializing camera...');
        updateStatus('Ready to publish. Initializing camera...', 'info');

        const cameraSuccess = await initializeCamera();
        if (cameraSuccess) {
            updateStatus('Camera ready. Configure settings and click Start Publishing.', 'success');
        } else {
            updateStatus('Camera failed to initialize. You can try manually or use screen share.', 'warning');
        }
    }

    // Auto-initialize camera
    initializeOnLoad();

    // Handle page visibility changes to ensure canvas keeps rendering when tab is hidden
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            log('📱 Tab hidden - fallback timer should keep canvas rendering');
        } else {
            log('📱 Tab visible - restarting requestAnimationFrame if needed');
            if ((showCropPreview || isRenderingForPublish) && !animationFrame) {
                startCanvasRendering();
            }
        }
    });

    // Set up uniform crop input field event listener
    if (uniformCropInput) {
        uniformCropInput.addEventListener('input', updateUniformCrop);
        updateUniformCrop(); // Initialize value
        log('🎛️ Uniform crop control initialized');
    } else {
        log('⚠️ Uniform crop control element not found');
    }

})();