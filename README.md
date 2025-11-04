# VDO.Ninja WebRTC Streaming Examples

Real-world examples for integrating [VDO.Ninja](https://vdo.ninja) (open-source WebRTC platform) for low-latency video streaming, with special focus on VR teleoperation use cases.

## Overview

This repository showcases practical implementations of VDO.Ninja's WebRTC streaming SDK for:

- **High-quality video publishing** with side-by-side (SBS) cropping for VR cameras
- **Real-time video playback** with minimal latency
- **Canvas-based video processing** before streaming
- **Automated stream quality management**

### What is VDO.Ninja?

[VDO.Ninja](https://github.com/steveseguin/vdo.ninja) is a powerful, free, and open-source WebRTC platform that enables:
- Peer-to-peer video streaming without servers
- Ultra-low latency (typically <200ms)
- No bandwidth limits
- Browser-based, no installation required
- Perfect for teleoperation, remote collaboration, and live streaming

## Features Demonstrated

### Publisher (VR Camera with SBS Cropping)

- **Side-by-Side Cropping**: Process 3840x1920 VR camera streams by cropping uniform margins from each eye
- **Real-time Canvas Processing**: Apply transformations before streaming
- **Quality Controls**: Configurable bitrate, resolution, and frame rate
- **Multiple Sources**: Support for both webcam and screen share
- **Live Preview**: See cropped output before publishing
- **High Bitrate Streaming**: Up to 8 Mbps for professional quality

### Player (2D Video Viewer)

- **Simple Integration**: Minimal code to receive VDO.Ninja streams
- **Auto-connect**: Configurable room-based connections
- **Quality Monitoring**: Real-time stream statistics
- **Fullscreen Support**: Immersive viewing experience

## Quick Start

### Prerequisites

- Modern web browser (Chrome, Firefox, Edge, Safari)
- HTTPS server (required for WebRTC/camera access)
- VDO.Ninja SDK (included via CDN or download separately)

### 1. Download VDO.Ninja SDK

The SDK is a single JavaScript file. You can:

**Option A: Use CDN** (add to your HTML):
```html
<script src="https://vdo.ninja/SDK/vdo.ninja.sdk.js"></script>
```

**Option B: Self-host**:
- Download from: https://github.com/steveseguin/vdo.ninja/blob/main/SDK/vdo.ninja.sdk.js
- Place in your `js/` directory
- Reference: `<script src="js/vdo.ninja.sdk.js"></script>`

### 2. Set Up Publisher

```bash
# Start HTTPS server (required for camera access)
python3 -m http.server 8000 --bind localhost
# or use: npx http-server -p 8000 -S
```

Open `publisher/publisher.html` in your browser:
1. Allow camera access
2. Enter a room ID (e.g., "my-vr-stream")
3. Configure quality settings (default: 3840x1920 @ 30fps for VR)
4. Adjust cropping if needed (uniform crop applies to all sides)
5. Click "Start Publishing"

### 3. Set Up Player

Open `player/player-2d.html` in another browser/tab/computer:
1. Enter the same room ID
2. Click "Connect"
3. Stream should appear within seconds

## Publisher Configuration

### Video Quality Presets

| Preset | Resolution | Use Case |
|--------|------------|----------|
| **VR** | 3840x1920 | Side-by-side VR cameras (1920x1920 per eye) |
| Custom | Any | Define your own constraints |

### Frame Rate Options

- **30 fps**: Recommended for most use cases, good balance
- **60 fps**: Smoother motion, higher bandwidth

### Bitrate Settings

Configured in `js/publisher.js:591-596`:
```javascript
await vdo.publish(streamToPublish, {
    streamID: roomId,
    bitrate: 5000,    // Target: 5 Mbps
    quality: 2,       // High quality setting
    maxbitrate: 8000, // Maximum: 8 Mbps
    resolution: 2000  // High resolution setting
});
```

**Recommended bitrates:**
- **2-3 Mbps**: Standard quality, works on most networks
- **5 Mbps**: High quality (default)
- **8 Mbps**: Maximum quality for professional setups

## Side-by-Side (SBS) Cropping

VR cameras typically output side-by-side format (two images side-by-side for left/right eyes). The publisher includes intelligent cropping:

### How It Works

1. **Uniform Crop**: Apply same crop to all sides of both left and right images
2. **Real-time Canvas Rendering**: Process video on HTML5 canvas
3. **Stream Canvas Output**: Send cropped version via VDO.Ninja

### Crop Controls

- **Uniform Crop**: Single value (in pixels) applied to all 4 sides
- **Live Preview**: Toggle to see cropped output before publishing
- **Publish Original**: Option to bypass cropping entirely

### Example

For a 3840x1920 VR stream with 250px uniform crop:

**Original:**
- Total: 3840x1920
- Per eye: 1920x1920

**After crop:**
- Remove 250px from top, bottom, left, right of each eye
- Per eye: 1420x1420 (1920 - 500)
- Total output: 2840x1420

This removes edge distortion common in VR cameras while maintaining stereo effect.

## Architecture

### Publisher Flow

```
Camera/Screen
    ↓
getUserMedia() / getDisplayMedia()
    ↓
HTML5 <video> element
    ↓
Canvas processing (optional cropping)
    ↓
canvas.captureStream()
    ↓
VDO.Ninja SDK
    ↓
WebRTC peer connection
    ↓
Viewer
```

### Player Flow

```
Room ID → VDO.Ninja SDK → WebRTC connection → <video> element → Display
```

## API Examples

### Publishing a Stream

```javascript
// Initialize SDK
const vdo = new VDONinjaSDK();

// Set up event listeners
vdo.addEventListener('connected', () => {
    console.log('Connected to VDO.Ninja servers');
});

vdo.addEventListener('viewAdded', (event) => {
    console.log('New viewer joined:', event.detail);
});

// Connect and join room
await vdo.connect();
await vdo.joinRoom({ room: 'my-room-id' });

// Get camera stream
const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: 3840, height: 1920, frameRate: 30 },
    audio: true
});

// Publish with high quality settings
await vdo.publish(stream, {
    streamID: 'my-room-id',
    bitrate: 5000,
    quality: 2,
    maxbitrate: 8000,
    resolution: 2000
});
```

### Viewing a Stream

```javascript
// Initialize SDK
const vdo = new VDONinjaSDK();

// Set up track handler
vdo.addEventListener('track', async (event) => {
    const { track } = event.detail;

    // Create MediaStream from received track
    if (!videoElement.srcObject) {
        videoElement.srcObject = new MediaStream();
    }
    videoElement.srcObject.addTrack(track);
});

// Connect and view
await vdo.connect();
await vdo.joinRoom({ room: 'my-room-id' });
await vdo.view('my-room-id', {
    audio: true,
    video: true,
    bitrate: 5000,
    resolution: 2000,
    quality: 2
});
```

## File Structure

```
vdo-ninja-webrtc-examples/
├── publisher/
│   └── publisher.html       # VR camera publisher with SBS cropping
├── player/
│   └── player-2d.html       # Simple 2D video player
├── js/
│   └── publisher.js         # Publisher logic with canvas processing
├── README.md                # This file
└── SETUP.md                 # Detailed setup guide
```

## Configuration

### Publisher Settings (`js/publisher.js`)

**Quality Settings** (lines 396-415):
```javascript
function getVideoConstraints() {
    return {
        audio: true,
        video: {
            width: 3840,       // Total SBS width
            height: 1920,      // VR camera height
            frameRate: 30,     // FPS
            facingMode: 'user' // Front camera
        }
    };
}
```

**Streaming Settings** (lines 589-597):
```javascript
await vdo.publish(streamToPublish, {
    streamID: roomId,
    bitrate: 5000,        // Target bitrate (Kbps)
    quality: 2,           // 0=low, 1=medium, 2=high
    maxbitrate: 8000,     // Max bitrate cap (Kbps)
    resolution: 2000      // Resolution preference
});
```

**Canvas Rendering** (lines 169-236):
- `showCropPreview`: Toggle real-time preview (default: true)
- `uniformCrop`: Pixels to crop from all sides (default: 250)
- `publishCroppedStream`: Send cropped vs original (default: true)

### Player Settings (`player/player-2d.html`)

Update room ID and quality preferences in the connect function (around line 250):

```javascript
await vdo.view(roomId, {
    audio: true,
    video: true,
    bitrate: 5000,
    resolution: 2000,
    quality: 2,
    maxbitrate: 8000
});
```

## Troubleshooting

### Camera Not Accessible

- **HTTPS Required**: WebRTC getUserMedia() only works on HTTPS (or localhost)
- **Permissions**: Check browser permissions for camera/microphone
- **Browser Support**: Use Chrome, Firefox, Edge, or Safari (latest versions)

### Poor Video Quality

- **Increase Bitrate**: Adjust `bitrate` and `maxbitrate` parameters
- **Network Bandwidth**: Ensure sufficient upload speed (test: speedtest.net)
- **Resolution Settings**: Higher `resolution` parameter requests better quality
- **Quality Parameter**: Set `quality: 2` for highest quality

### High Latency

- **Network Issues**: Check ping between publisher and viewer
- **VDO.Ninja Servers**: Usually <100ms, but varies by location
- **Browser Performance**: Close unnecessary tabs, use desktop browser
- **Hardware Acceleration**: Enable in browser settings

### Canvas Not Rendering (Linux/Ubuntu)

The publisher includes fallback timer rendering for compatibility:
- Uses both `requestAnimationFrame` and `setTimeout` for reliability
- Automatically detects Linux and adjusts rendering strategy
- Check console for rendering debug logs

### Stream Not Connecting

- **Room ID Mismatch**: Ensure publisher and viewer use exact same room ID
- **Firewall**: Check firewall isn't blocking WebRTC (ports UDP 1024-65535)
- **VPN/Proxy**: Some VPNs block WebRTC, try disabling temporarily
- **Browser Console**: Check for errors, especially CORS or security issues

## Advanced Usage

### Custom Canvas Processing

Modify the canvas rendering in `js/publisher.js` (function `renderCanvasFrame`, line 256) to apply custom transformations:

```javascript
// Example: Apply filters, overlays, or corrections
canvasCtx.filter = 'brightness(1.1) contrast(1.05)';
canvasCtx.drawImage(localVideo, ...);
canvasCtx.filter = 'none'; // Reset
```

### Multiple Streams

To publish multiple streams from one page:

```javascript
const vdo1 = new VDONinjaSDK();
const vdo2 = new VDONinjaSDK();

await vdo1.connect();
await vdo1.joinRoom({ room: 'room-1' });
await vdo1.publish(stream1, { streamID: 'stream-1' });

await vdo2.connect();
await vdo2.joinRoom({ room: 'room-2' });
await vdo2.publish(stream2, { streamID: 'stream-2' });
```

### Data Channels

VDO.Ninja supports data channels alongside video:

```javascript
// Publisher side
vdo.addEventListener('dataReceived', (event) => {
    console.log('Data from viewer:', event.detail.data);
});

// Viewer side
vdo.sendData({ message: 'Hello publisher!' });
```

## Performance Tips

1. **Use Hardware Encoding**: Ensure browser can use GPU encoding (Chrome: chrome://gpu)
2. **Close Background Apps**: Free up CPU/GPU resources
3. **Wired Connection**: Prefer Ethernet over WiFi for stability
4. **Reduce Resolution**: Lower camera resolution if bandwidth limited
5. **Disable Preview**: Turn off crop preview when not needed to save CPU

## Browser Compatibility

| Browser | Publishing | Viewing | Notes |
|---------|-----------|---------|-------|
| **Chrome** | ✅ | ✅ | Best performance, recommended |
| **Edge** | ✅ | ✅ | Chromium-based, excellent support |
| **Firefox** | ✅ | ✅ | Good support, slightly lower performance |
| **Safari** | ✅ | ✅ | Works well on macOS/iOS |

## Use Cases

### VR Teleoperation

- Stream stereoscopic camera feed from remote robot
- Low latency (<200ms) for real-time control
- High resolution (3840x1920) for immersive experience
- SBS cropping removes lens distortion

### Remote Collaboration

- Screen sharing with annotations
- Multi-party video conferencing
- Broadcast presentations to large audiences

### Live Streaming

- Concert/event streaming to multiple viewers
- Gaming broadcasts with low latency
- Educational content delivery

## Security Considerations

- **End-to-End Encryption**: VDO.Ninja uses WebRTC encryption (DTLS-SRTP)
- **Room Passwords**: Add password parameter to `joinRoom()`
- **Private Rooms**: Use unique, random room IDs
- **HTTPS Only**: Always serve over HTTPS in production

## Resources

- **VDO.Ninja Website**: https://vdo.ninja
- **VDO.Ninja GitHub**: https://github.com/steveseguin/vdo.ninja
- **SDK Documentation**: https://github.com/steveseguin/vdo.ninja/tree/main/SDK
- **Community Discord**: https://discord.vdo.ninja
- **WebRTC Standards**: https://webrtc.org

## Credits

- **VDO.Ninja**: Created by [Steve Seguin](https://github.com/steveseguin)
- Examples developed for VR teleoperation research
- Canvas processing techniques adapted for stereoscopic video

## Contributing

Contributions welcome! Please:
- Test on actual hardware before submitting
- Document any new features clearly
- Follow existing code style
- Include usage examples

## License

These examples are provided as-is for educational and research purposes.

**VDO.Ninja** itself is licensed separately - see https://github.com/steveseguin/vdo.ninja/blob/main/LICENSE.md
