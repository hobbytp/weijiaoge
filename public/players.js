export function scenePlayer(html, title) {
  if (!/^<!doctype html>/i.test(html)) throw Error('无法隔离作品');
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline' blob:;style-src 'unsafe-inline';img-src data: blob:;media-src data: blob:;worker-src blob:;form-action 'none';base-uri 'none'">`;
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.sandbox = 'allow-scripts';
  frame.srcdoc = html.replace(/^<!doctype html>/i, '<!doctype html>' + policy);
  return frame;
}

export function postPlayer(source, title) {
  const id = /^https:\/\/x\.com\/\w+\/status\/(\d+)$/.exec(source)?.[1];
  if (!id) throw Error('原帖链接无效');
  const frame = document.createElement('iframe');
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  frame.src = `https://platform.twitter.com/embed/Tweet.html?dnt=true&lang=zh-cn&id=${id}&theme=${theme}`;
  frame.title = title + ' · X 原帖';
  frame.sandbox = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';
  frame.allowFullscreen = true;
  return frame;
}
