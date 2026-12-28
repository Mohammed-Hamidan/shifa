// Never cache authenticated pages, report downloads or request bodies.
self.addEventListener("fetch", (event) => {
    if (event.request.mode !== "navigate" || event.request.method !== "GET")
        return;
    event.respondWith(
        fetch(event.request).catch(
            () =>
                new Response(
                    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SHIFA</title><main style="font:18px system-ui;text-align:center;margin:18vh auto;color:#112a33"><h1>SHIFA · شفاء</h1><p dir="rtl">أعد الاتصال بالإنترنت ثم أعد المحاولة.</p><p>Reconnect and try again.</p><a href="/">إعادة المحاولة · Retry</a></main>',
                    {
                        status: 503,
                        headers: {
                            "Content-Type": "text/html; charset=utf-8",
                            "Cache-Control": "no-store",
                        },
                    },
                ),
        ),
    );
});
