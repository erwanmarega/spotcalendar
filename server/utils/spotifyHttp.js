const axios = require('axios');

// Share one FIFO queue across HTTP handlers and scheduled jobs in this process.
function createSpotifyHttp(maxActive, maxQueued, maxWaitMs) {
  let active = 0;
  const queue = [];
  const busy = () => Object.assign(new Error('Spotify est très sollicité, réessaie dans un instant'), { status: 503 });

  async function run(request) {
    if (active < maxActive) {
      active++;
    } else {
      if (queue.length >= maxQueued) throw busy();
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          queue.splice(queue.indexOf(start), 1);
          reject(busy());
        }, maxWaitMs);
        function start() {
          clearTimeout(timer);
          resolve();
        }
        queue.push(start);
      });
    }
    try {
      return await request();
    } finally {
      // Transfer the slot directly to the oldest waiter.
      if (queue.length) queue.shift()();
      else active--;
    }
  }

  const http = (config) => run(() => axios(config));
  http.get = (url, config) => run(() => axios.get(url, config));
  return http;
}

module.exports = createSpotifyHttp(12, 100, 5000);
module.exports.createSpotifyHttp = createSpotifyHttp;
