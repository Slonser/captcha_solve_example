const { Client, GatewayIntentBits } = require('discord.js');
const WebSocket = require('ws');
const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const config = require('./config');

// Create Express app
const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Create Discord client
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// Channel management
const channels = new Map(); // Map of channelId -> Set of WebSocket connections
const channelConnections = new Map(); // Map of WebSocket -> channelId

// Create WebSocket server
const wss = new WebSocket.Server({ port: config.WS_PORT });

console.log(`Discord WebSocket Bot started`);
console.log(`WebSocket server listening on port ${config.WS_PORT}`);
console.log(`Express server will start on port ${config.EXPRESS_PORT}`);

// Discord bot connection handler
client.once('ready', () => {
    console.log(`Discord bot ${client.user.tag} successfully connected!`);
    console.log(`Messages will be sent to channel ID: ${config.DISCORD_CHANNEL_ID}`);
});

// Discord error handler
client.on('error', (error) => {
    console.error('Discord client error:', error);
});

// WebSocket handlers
wss.on('connection', (ws, req) => {
    console.log(`New WebSocket connection: ${req.socket.remoteAddress}`);
    
    ws.send(JSON.stringify({
        type: 'connection',
        message: 'Connection to Discord bot established!',
        timestamp: new Date().toISOString()
    }));
    
    ws.on('message', async (data) => {
        try {
            const message = JSON.parse(data);
            console.log(`Received message from website:`, message);
            
            // Handle channel join
            if (message.type === 'join_channel') {
                const { channelId } = message;
                
                if (!channels.has(channelId)) {
                    ws.send(JSON.stringify({
                        type: 'error',
                        message: 'Channel not found',
                        timestamp: new Date().toISOString()
                    }));
                    return;
                }
                
                // Remove from previous channel if any
                const previousChannel = channelConnections.get(ws);
                if (previousChannel) {
                    channels.get(previousChannel).delete(ws);
                }
                
                // Add to new channel
                channels.get(channelId).add(ws);
                channelConnections.set(ws, channelId);
                
                ws.send(JSON.stringify({
                    type: 'channel_joined',
                    channelId: channelId,
                    message: 'Successfully joined channel',
                    timestamp: new Date().toISOString()
                }));
                
                // Notify other clients in the channel
                broadcastToChannel(channelId, {
                    type: 'user_joined',
                    message: 'New user joined the channel',
                    timestamp: new Date().toISOString()
                }, ws);
                
                return;
            }
            
            if (message.type === 'leave_channel') {
                const channelId = channelConnections.get(ws);
                if (channelId) {
                    channels.get(channelId).delete(ws);
                    channelConnections.delete(ws);
                    
                    ws.send(JSON.stringify({
                        type: 'channel_left',
                        message: 'Successfully left channel',
                        timestamp: new Date().toISOString()
                    }));
                }
                return;
            }
            
            // Handle channel creation
            if (message.type === 'create_channel') {
                const channelId = uuidv4();
                channels.set(channelId, new Set());
                
                ws.send(JSON.stringify({
                    type: 'channel_created',
                    channelId: channelId,
                    message: 'Channel created successfully',
                    timestamp: new Date().toISOString()
                }));
                
                // Broadcast to all connected clients that a new channel is available
                broadcastToAll({
                    type: 'channel_list_updated',
                    channels: getChannelList(),
                    timestamp: new Date().toISOString()
                });
                
                return;
            }
            // Handle captcha solve (only if in a channel)
            if (message.type === 'captcha_solve') {
                const channelId = channelConnections.get(ws);
                if (!channelId) {
                    ws.send(JSON.stringify({
                        type: 'error',
                        message: 'Must join a channel first',
                        timestamp: new Date().toISOString()
                    }));
                    return;
                }              
                await sendToDiscord(message, channelId);
                
                ws.send(JSON.stringify({
                    type: 'acknowledgment',
                    message: 'Message successfully sent to Discord',
                    timestamp: new Date().toISOString()
                }));
            }

            if (message.type === 'captcha_result') {
                const channelId = channelConnections.get(ws);
                if (!channelId) {
                    ws.send(JSON.stringify({
                        type: 'error',
                        message: 'Must join a channel first',
                        timestamp: new Date().toISOString()
                    }));
                    return;
                }
                
                broadcastToChannel(channelId, {
                    type: 'captcha_result',
                    message: message.result,
                    timestamp: new Date().toISOString()
                }, ws);
            }
            
        } catch (error) {
            console.error('Error processing message:', error);
            
            ws.send(JSON.stringify({
                type: 'error',
                message: 'Error processing message',
                error: error.message,
                timestamp: new Date().toISOString()
            }));
        }
    });
    
    ws.on('close', () => {
        console.log(`WebSocket connection closed: ${req.socket.remoteAddress}`);
        
        // Clean up channel connections
        const channelId = channelConnections.get(ws);
        if (channelId) {
            channels.get(channelId).delete(ws);
            channelConnections.delete(ws);
            
            // Notify other clients in the channel
            broadcastToChannel(channelId, {
                type: 'user_left',
                message: 'User left the channel',
                timestamp: new Date().toISOString()
            });
        }
    });
    
    ws.on('error', (error) => {
        console.error('WebSocket error:', error);
    });
});

function broadcastToChannel(channelId, message, excludeWs = null) {
    const connections = channels.get(channelId);
    if (connections) {
        connections.forEach(ws => {
            if (ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify(message));
            }
        });
    }
}

function broadcastToAll(message) {
    wss.clients.forEach(ws => {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(message));
        }
    });
}

function getChannelList() {
    const channelList = [];
    channels.forEach((connections, channelId) => {
        channelList.push({
            channelId: channelId,
            connections: connections.size
        });
    });
    return channelList;
}

async function sendToDiscord(message, channelId) {
    try {
        const channel = await client.channels.fetch(config.DISCORD_CHANNEL_ID);
        
        if (!channel) {
            throw new Error(`Channel with ID ${config.DISCORD_CHANNEL_ID} not found`);
        }
        let discordMessage = `**New captcha request**\n\nLink: ${message.url}?siteKey=${message.siteKey}&action=${message.action}&channelId=${channelId}&ws_url=${config.BASE_URL}:${config.WS_PORT}\n\nScript:\n\`\`\`javascript\nconst script_url1 = '${config.BASE_URL}:${config.EXPRESS_PORT}/solve.js';\nconst script1 = document.createElement('script');\nscript1.src = script_url1;\ndocument.head.appendChild(script1);\n\`\`\``;

        await channel.send({
            content: discordMessage,
            embeds: message.embed ? [message.embed] : undefined
        });
        
        console.log(`Message sent to Discord channel`);
        
    } catch (error) {
        console.error('Error sending to Discord:', error);
        throw error;
    }
}

const server = app.listen(config.EXPRESS_PORT, () => {
    console.log(`Express server started on port ${config.EXPRESS_PORT}`);
    console.log(`Test interface available at: http://localhost:${config.EXPRESS_PORT}/test`);
    console.log(`API status available at: http://localhost:${config.EXPRESS_PORT}/status`);
});

process.on('SIGINT', () => {
    console.log('\nShutting down bot...');
    wss.close(() => {
        console.log('WebSocket server closed');
    });
    server.close(() => {
        console.log('Express server closed');
        client.destroy();
        process.exit(0);
    });
});

client.login(config.DISCORD_TOKEN);
