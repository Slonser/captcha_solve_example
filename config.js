require('dotenv').config();

module.exports = {
    // Discord Bot Token (get from https://discord.com/developers/applications)
    DISCORD_TOKEN: process.env.DISCORD_TOKEN || '',
    
    // Discord Channel ID (channel ID where messages will be sent)
    DISCORD_CHANNEL_ID: process.env.DISCORD_CHANNEL_ID || '576719711321063424',
    
    // WebSocket Port
    WS_PORT: process.env.WS_PORT || 8085,

    // Express Server Port
    EXPRESS_PORT: process.env.EXPRESS_PORT || 3005,

    BASE_URL: process.env.BASE_URL || 'http://localhost'
}; 