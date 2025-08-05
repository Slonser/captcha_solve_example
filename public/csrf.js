async function getToken(siteKey, action, ws_url, url) {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(ws_url);
        ws.onmessage = function(event) {
            console.log(event);
            let data = JSON.parse(event.data);
            if(data.type === 'captcha_result') {  
                resolve(data.message);
            }
            if(data.type === 'channel_created') {
                ws.send(JSON.stringify({
                    type: 'join_channel',
                    channelId: data.channelId
                }));
                window.channelId = data.channelId;
            }
            if(data.type === 'channel_joined') {
                ws.send(JSON.stringify({
                    type: 'captcha_solve',
                    siteKey: siteKey,
                    action: action,
                    url: url || window.location.href,
                    channelId: window.channelId
                }));
            }
        }
        ws.onopen = function() {
            ws.send(JSON.stringify({
                type: 'create_channel',
            }));
        }
        ws.onerror = function(event) {
            reject(event);
        }
    });
}