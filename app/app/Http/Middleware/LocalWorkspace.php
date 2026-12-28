<?php

namespace App\Http\Middleware;

use App\Support\Inbox;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;

class LocalWorkspace extends Middleware
{
    public function handle(Request $request, Closure $next)
    {
        $loopback = in_array($request->ip(), ['127.0.0.1', '::1'], true)
            && in_array($request->getHost(), ['localhost', '127.0.0.1', '[::1]'], true);
        $preview = app()->environment('staging') && config('shifa.preview')
            && ! config('app.debug') && config('session.encrypt') && config('session.http_only')
            && config('session.driver') === 'database'
            && $request->getSchemeAndHttpHost() === rtrim(config('app.url'), '/')
            && ($loopback || ($request->isSecure() && config('session.secure')));
        abort_unless($preview || ($loopback && app()->environment('local', 'testing')), 404);
        abort_if($preview && $request->is('demo'), 404);
        Inertia::encryptHistory();
        $response = parent::handle($request, $next);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'same-origin');
        if ($preview) {
            $response->headers->set('X-Robots-Tag', 'noindex, nofollow');
            $response->headers->set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
        }

        return $response;
    }

    public function share(Request $request): array
    {
        return [...parent::share($request),
            'demoEnabled' => app()->environment('local', 'testing'),
            'unread' => fn () => Inbox::items($request)->where('read', false)->count(),
            'context' => fn () => session('context'),
            'staff' => fn () => $request->user()?->handle,
            'grant' => fn () => $request->attributes->get('grant'),
            'choices' => fn () => $request->attributes->get('choices'),
            'facility' => fn () => $request->attributes->get('grant')?->site,
        ];
    }
}
