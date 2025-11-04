# Setup Guide

Detailed instructions for setting up VDO.Ninja WebRTC streaming examples.

## Step 1: Download the Repository

```bash
git clone <your-repo-url>
cd vdo-ninja-webrtc-examples
```

## Step 2: Get VDO.Ninja SDK

### Option A: Use CDN (Easiest)

The examples already reference the SDK via CDN:
```html
<script src="https://vdo.ninja/SDK/vdo.ninja.sdk.js"></script>
```

No additional download needed!

### Option B: Self-Host (Recommended for Production)

1. Download the SDK:
   ```bash
   mkdir -p js
   curl -o js/vdo-ninja-sdk.js https://raw.githubusercontent.com/steveseguin/vdo.ninja/main/SDK/vdo.ninja.sdk.js
   ```

2. Update HTML files to use local SDK:
   ```html
   <script src="../js/vdo-ninja-sdk.js"></script>
   ```

## Step 3: Start HTTPS Server

WebRTC **requires HTTPS** (except on localhost). Choose one method:

### Method A: Python (Simple, Localhost Only)

```bash
# Python 3
python3 -m http.server 8000

# Access at: http://localhost:8000
```

**Note**: This works for localhost testing but won't work across network.

### Method B: http-server with SSL (For Network Access)

```bash
# Install http-server globally
npm install -g http-server

# Generate self-signed certificate (first time only)
openssl req -newkey rsa:2048 -new -nodes -x509 -days 365 -keyout key.pem -out cert.pem

# Start HTTPS server
http-server -p 8443 -S -C cert.pem -K key.pem

# Access at: https://localhost:8443
# Or from network: https://YOUR_IP:8443
```

**Note**: You'll see a security warning (self-signed cert). Click "Advanced" → "Proceed anyway"

### Method C: Caddy (Auto HTTPS, Production)

1. Install Caddy: https://caddyserver.com/docs/install

2. Create `Caddyfile`:
   ```
   yourdomain.com {
       root * .
       file_server
   }
   ```

3. Run:
   ```bash
   caddy run
   ```

## Step 4: Test Publisher

1. Open browser to: `https://localhost:8443/publisher/publisher.html`

2. **Allow camera access** when prompted

3. You should see:
   - Your camera feed in the main video
   - Log messages in the console
   - Control panel on the left
   - "Camera initialized" message

4. **Configure settings**:
   - Room ID: Enter something memorable (e.g., "test-room-123")
   - Video Quality: VR (3840x1920) is default
   - Frame Rate: 30 fps is usually sufficient

5. **Test cropping** (optional):
   - Adjust "Uniform Crop" slider (default: 250px)
   - Check "Preview Crop" to see effect
   - Canvas should show side-by-side images with edges removed

6. **Start publishing**:
   - Click "Start Publishing"
   - Wait for "Publishing to room: test-room-123" message
   - Leave this browser tab open

## Step 5: Test Player

1. Open **second browser tab/window** to: `https://localhost:8443/player/player-2d.html`

   Or open on a different computer: `https://YOUR_IP:8443/player/player-2d.html`

2. **Enter same room ID** ("test-room-123")

3. Click "Connect"

4. You should see:
   - "Connecting..." status
   - "Connected" status (within 2-3 seconds)
   - Video stream appears

5. **If successful**:
   - Video should play with minimal latency (<200ms typically)
   - Quality indicator shows resolution
   - Debug log shows connection details

## Troubleshooting

### "Camera access denied"

**Fix**:
1. Check browser address bar for camera icon
2. Click and allow camera/microphone
3. Refresh page
4. On macOS: System Preferences → Security & Privacy → Camera → Enable for browser

### "Not connected to signaling server"

**Fix**:
1. Check internet connection
2. Verify VDO.Ninja servers are accessible: https://vdo.ninja
3. Try different VDO.Ninja server: `vdo.host = "wss://vdo-backup.ninja"`
4. Check browser console for errors

### "Cannot connect to localhost HTTPS"

**Fix**:
- Accept self-signed certificate warning
- Make sure you're using `https://` not `http://`
- For Chrome: type `thisisunsafe` on the warning page

### Video quality is poor

**Fix**:
1. Increase bitrate in publisher.js:
   ```javascript
   bitrate: 8000,      // Increase from 5000
   maxbitrate: 12000   // Increase from 8000
   ```

2. Check upload bandwidth (need ~5-8 Mbps for high quality)
3. Use wired Ethernet instead of WiFi
4. Close other bandwidth-intensive applications

### High latency (>500ms)

**Possible causes**:
- Network issues (check ping between devices)
- CPU overload (close unnecessary applications)
- Multiple streams running simultaneously
- Browser not using hardware encoding

**Fix**:
1. Check Chrome GPU status: chrome://gpu (look for "Video Encode" support)
2. Reduce resolution if needed
3. Lower frame rate to 15-20 fps
4. Disable crop preview to save CPU

### Canvas not rendering (black preview)

**Fix (Linux/Ubuntu specific)**:
1. Check browser console for errors
2. Ensure video has loaded: check `videoWidth` and `videoHeight` are not 0
3. Try different browser (Chrome usually works best)
4. Update graphics drivers
5. The code includes fallback rendering which should handle this

### Stream works locally but not over network

**Checklist**:
- [ ] Server running on `0.0.0.0` not `127.0.0.1`
- [ ] Firewall allows incoming port (8443 or whatever you chose)
- [ ] Using HTTPS not HTTP
- [ ] Using correct IP address (not localhost)
- [ ] Self-signed certificate accepted on remote device

### Room ID mismatch

**Symptoms**:
- Publisher says "Publishing"
- Viewer says "Connected" but no video appears

**Fix**:
- Triple-check room IDs match exactly (case-sensitive!)
- Look for leading/trailing spaces
- Try a simple room ID like "test123"

## Network Setup for Remote Access

### Find Your IP Address

**macOS/Linux**:
```bash
ipconfig getifaddr en0  # WiFi
# or
ipconfig getifaddr en1  # Ethernet
```

**Windows**:
```cmd
ipconfig
```

Look for "IPv4 Address"

### Firewall Configuration

**macOS**:
```bash
# Allow port 8443
sudo /usr/libexec/ApplicationFirewall/socketfilterfw --add /path/to/server
```

**Linux (ufw)**:
```bash
sudo ufw allow 8443/tcp
sudo ufw reload
```

**Windows**:
1. Windows Defender Firewall → Advanced Settings
2. Inbound Rules → New Rule
3. Port → TCP → Specific ports → 8443
4. Allow the connection → Apply to all profiles

### Test Connectivity

From remote device:
```bash
# Test if server is reachable
ping YOUR_IP

# Test if port is open (from another computer)
telnet YOUR_IP 8443
# or
nc -zv YOUR_IP 8443
```

## Production Deployment

### Using a VPS/Cloud Server

1. **Get a server** (DigitalOcean, AWS, Linode, etc.)

2. **Point domain** to server IP (via DNS A record)

3. **Install Caddy** (auto-HTTPS):
   ```bash
   sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https
   curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
   curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
   sudo apt update
   sudo apt install caddy
   ```

4. **Upload files** to `/var/www/vdo-examples/`

5. **Create Caddyfile**:
   ```
   yourdomain.com {
       root * /var/www/vdo-examples
       file_server

       # Enable CORS if needed
       header Access-Control-Allow-Origin *
   }
   ```

6. **Start Caddy**:
   ```bash
   sudo systemctl start caddy
   sudo systemctl enable caddy  # Start on boot
   ```

7. **Access**:
   - Publisher: https://yourdomain.com/publisher/publisher.html
   - Player: https://yourdomain.com/player/player-2d.html

### Security Best Practices

1. **Use room passwords**:
   ```javascript
   await vdo.joinRoom({
       room: 'my-room',
       password: 'secure-password-here'
   });
   ```

2. **Generate random room IDs**:
   ```javascript
   const roomId = 'room-' + Math.random().toString(36).substring(2, 15);
   ```

3. **Implement authentication** (add your own login system)

4. **Rate limiting** (use reverse proxy like nginx/Caddy)

5. **Monitor usage** (VDO.Ninja is free but has fair use limits)

## Advanced Configuration

### Custom VDO.Ninja Server

If you want to run your own VDO.Ninja server:

1. Follow: https://github.com/steveseguin/vdo.ninja#self-hosting

2. Update `host` in examples:
   ```javascript
   const vdo = new VDONinjaSDK({
       host: 'wss://your-vdo-server.com'
   });
   ```

### Custom TURN/STUN Servers

For better connectivity, add TURN servers:

```javascript
const vdo = new VDONinjaSDK({
    turnServers: [{
        urls: 'turn:your-turn-server.com:3478',
        username: 'user',
        credential: 'pass'
    }],
    stunServers: [{
        urls: 'stun:stun.l.google.com:19302'
    }]
});
```

## Next Steps

1. ✅ Publisher working locally
2. ✅ Player receiving stream
3. ✅ Test over network
4. → Customize for your use case
5. → Deploy to production (optional)

## Getting Help

- Check browser console (F12) for errors
- Review VDO.Ninja documentation: https://github.com/steveseguin/vdo.ninja/wiki
- Join Discord community: https://discord.vdo.ninja
- Open GitHub issue with:
  - Browser and version
  - Operating system
  - Console errors
  - Network setup (local/remote)
