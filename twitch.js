// Read only connection to a Twitch chat. No login and no key: it joins as an anonymous viewer.
export function connectTwitch(channel, onMsg, onStatus) {
  let ws = null, dead = false;
  const open = () => {
    ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    ws.onopen = () => { ws.send('NICK justinfan' + Math.floor(10000 + Math.random() * 80000)); ws.send('JOIN #' + channel.toLowerCase()); onStatus('live'); };
    ws.onmessage = (e) => {
      for (const line of String(e.data).split('\r\n')) {
        if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
        const m = line.match(/^:(\w+)!\S+ PRIVMSG #\S+ :(.*)$/);
        if (m) onMsg(m[1], m[2].trim());
      }
    };
    ws.onclose = () => { onStatus('off'); if (!dead) setTimeout(open, 5000); };
    ws.onerror = () => { try { ws.close(); } catch (e) { /* already closed */ } };
  };
  open();
  return () => { dead = true; try { ws.close(); } catch (e) { /* already closed */ } };
}
