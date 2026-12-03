/**
 * Minimal, dependency-free SMTP client (implicit TLS on 465, or STARTTLS on 587) — enough to send
 * one multipart (text + HTML) message through Gmail with an App Password.
 *   SMTP_HOST (smtp.gmail.com) · SMTP_PORT (465) · SMTP_USER · SMTP_PASS (16-char App Password)
 * Credentials live only in server environment variables and never appear in error messages.
 */
import tls from 'node:tls';
import net from 'node:net';
import crypto from 'node:crypto';

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const wrap76 = (s) => s.replace(/.{1,76}/g, '$&\r\n');
const encodeHeader = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

/** "Name <addr>" → { name, addr } */
export function parseAddress(v) {
  const m = String(v).match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, ''), addr: m[2].trim() } : { name: '', addr: String(v).trim() };
}
const fmtAddress = ({ name, addr }) => (name ? `${encodeHeader(name)} <${addr}>` : addr);

export function buildMessage({ from, to, replyTo, subject, text, html }) {
  const boundary = `fe_${crypto.randomBytes(12).toString('hex')}`;
  const domain = from.addr.split('@')[1] || 'localhost';
  const headers = [
    `From: ${fmtAddress(from)}`,
    `To: ${to}`,
    ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const part = (type, body) => [`--${boundary}`, `Content-Type: ${type}; charset=UTF-8`, 'Content-Transfer-Encoding: base64', '', wrap76(b64(body))].join('\r\n');
  return [...headers, '', part('text/plain', text || ''), part('text/html', html || ''), `--${boundary}--`, ''].join('\r\n');
}

function session(socket) {
  let buf = '';
  let waiter = null;
  const tryResolve = () => {
    // A complete reply ends with a line "NNN text" (space after the code; "NNN-" means more lines follow).
    const lines = buf.split('\r\n');
    for (let i = 0; i < lines.length - 1; i++) {
      if (/^\d{3}( |$)/.test(lines[i])) {
        const text = lines.slice(0, i + 1).join(' ');
        buf = lines.slice(i + 1).join('\r\n');
        const w = waiter;
        waiter = null;
        w?.resolve({ code: Number(lines[i].slice(0, 3)), text });
        return;
      }
    }
  };
  const onData = (d) => {
    buf += d.toString('utf8');
    if (waiter) tryResolve();
  };
  const onError = (e) => waiter?.reject(e);
  socket.on('data', onData);
  socket.on('error', onError);
  const read = () =>
    new Promise((resolve, reject) => {
      waiter = { resolve, reject };
      tryResolve();
    });
  return {
    read,
    // `label` names the step in errors — never the line itself, which may carry credentials.
    async cmd(line, expect, label = line.split(' ')[0]) {
      socket.write(line + '\r\n');
      const r = await read();
      if (expect && !expect.includes(r.code)) throw new Error(`SMTP ${label} failed: ${r.text}`);
      return r;
    },
    detach() {
      socket.off('data', onData);
      socket.off('error', onError);
    },
  };
}

const connect = (host, port, secure, timeout) =>
  new Promise((resolve, reject) => {
    const s = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    s.setTimeout(timeout, () => s.destroy(new Error('SMTP timeout')));
    s.once(secure ? 'secureConnect' : 'connect', () => resolve(s));
    s.once('error', reject);
  });

/**
 * Send one message. Throws on any SMTP error.
 * `secure`: true = implicit TLS (465). false = STARTTLS upgrade (587). `insecurePlain` is for local tests only.
 */
export async function smtpSend({ host, port = 465, user, pass, secure = port === 465, insecurePlain = false, from, to, replyTo, subject, text, html, timeout = 20000 }) {
  let socket = await connect(host, port, secure, timeout);
  let s = session(socket);
  try {
    let r = await s.read();
    if (r.code !== 220) throw new Error(`SMTP greeting failed: ${r.text}`);
    const name = 'flareedit.app';
    r = await s.cmd(`EHLO ${name}`, [250]);
    if (!secure && !insecurePlain) {
      if (!/STARTTLS/i.test(r.text)) throw new Error('SMTP server does not offer STARTTLS');
      await s.cmd('STARTTLS', [220]);
      s.detach();
      socket = await new Promise((resolve, reject) => {
        const t = tls.connect({ socket, servername: host }, () => resolve(t));
        t.once('error', reject);
      });
      s = session(socket);
      await s.cmd(`EHLO ${name}`, [250]);
    }
    await s.cmd('AUTH LOGIN', [334]);
    await s.cmd(b64(user), [334], 'AUTH user');
    await s.cmd(b64(pass), [235], 'AUTH password');
    await s.cmd(`MAIL FROM:<${from.addr}>`, [250]);
    await s.cmd(`RCPT TO:<${to}>`, [250, 251]);
    await s.cmd('DATA', [354]);
    const body = buildMessage({ from, to, replyTo, subject, text, html });
    const done = await s.cmd(`${body}\r\n.`, [250], 'message');
    await s.cmd('QUIT').catch(() => {});
    return { id: (done.text.match(/id=(\S+)|\s(\S+)\s+-\s+gsmtp/i) || [])[1] || (done.text.match(/\s(\S+)\s+-\s+gsmtp/i) || [])[1] || null };
  } finally {
    socket.destroy();
  }
}
