// Never cache classroom records, auth callbacks or private files on shared devices.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => new Response(
    `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
     <meta name="viewport" content="width=device-width,initial-scale=1">
     <title>مية مية</title><body style="background:#f3f8f9;color:#123454;text-align:center;padding:12vh 1rem;font:18px system-ui">
     <h1>مية مية</h1><p>تعذّر الاتصال بالمنصة. تحقق من الإنترنت ثم أعد المحاولة.</p>
     <p lang="en" dir="ltr">Check your internet connection and retry.</p>
     <button style="background:#08766e;color:white;padding:14px;border:none;border-radius:10px" onclick="location.reload()">إعادة المحاولة · Retry</button></body></html>`,
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});
