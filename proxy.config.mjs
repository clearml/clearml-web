const targets = [
  'https://api.trains-master.hosted.allegro.ai',     // 1
  'http://trains-ami.qa.allegro.ai:8008',            // 2
];

const PROXY_CONFIG = {
  '/files': {
    target: 'https://files.trains-master.hosted.allegro.ai',
    secure: true,
    changeOrigin: true,
    cookieDomainRewrite: 'localhost',
    pathRewrite: {
      '/files': ''
    },
  }
};

targets.forEach((target, i) => {
  const path = `/service/${i + 1}/api`;
  PROXY_CONFIG[path] = {
    target: target,
    secure: true,
    changeOrigin: true,
    cookieDomainRewrite: 'localhost',
    logLevel: 'debug',
    pathRewrite: {
      [`^${path}`]: ''
    }
  };
});

export default PROXY_CONFIG;
