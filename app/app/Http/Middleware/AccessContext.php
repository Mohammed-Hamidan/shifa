<?php

namespace App\Http\Middleware;

use App\Support\Access;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class AccessContext
{
    public function handle(Request $r, Closure $next)
    {
        $run = function () use ($r, $next) {
            $user = $r->user();
            $device = DB::table('staff_sessions')->where('id', session('device'))->where('user_id', $user->id)->whereNull('revoked');
            if (! $user->enabled || ! $device->exists()) {
                return Access::end();
            }
            $device->update(['seen' => now()]);
            $choices = Access::choices($user);
            $grant = $choices->firstWhere('id', session('grant'));
            if (! $r->isMethod('GET') && ! hash_equals((string) session('context'), (string) $r->header('X-Workspace'))) {
                return Inertia::location(url('/'));
            }
            if (! $grant && ! $r->is('workspaces')) {
                return Access::select(null);
            }
            $r->attributes->set('grant', $grant);
            $r->attributes->set('choices', $choices);
            if ($r->is('patients*', 'appointments*', 'visits*')) {
                abort_unless($grant?->role === 'HO', 403);
            }

            return $next($r);
        };

        return $r->isMethodSafe() ? $run() : DB::transaction($run);
    }
}
