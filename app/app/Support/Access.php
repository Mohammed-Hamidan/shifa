<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;

class Access
{
    public static function log(string $action, string $target, ?string $reason = null): void
    {
        DB::table('access_events')->insert(compact('action', 'target', 'reason') + ['actor' => auth()->id(), 'created_at' => now()]);
    }

    public static function choices(User $user)
    {
        $day = today()->toDateString();

        return DB::table('assignments as a')->leftJoin('facilities as f', 'a.site', '=', 'f.code')
            ->where('a.user_id', $user->id)->where('a.state', 'active')
            ->where('a.starts', '<=', $day)->where('a.ends', '>', $day)
            ->where(function ($q) use ($day) {
                $q->where(fn ($q) => $q->whereIn('a.role', ['HO', 'FM', 'PT', 'LT', 'PH'])->where('f.state', 'active')->where('f.opens', '<=', $day))
                    ->orWhere(fn ($q) => $q->whereIn('a.role', ['NM', 'SA', 'RC', 'DA'])->whereNull('a.site'));
            })->orderByDesc('a.site')->get(['a.id', 'a.role', 'a.site', 'a.region', 'f.ar', 'f.en', 'a.clinical_sign', 'a.export_reports']);
    }

    public static function begin(User $user, bool $demo = false)
    {
        Auth::login($user);
        session()->regenerate();
        $id = Str::uuid()->toString();
        DB::table('staff_sessions')->insert(['id' => $id, 'user_id' => $user->id, 'started' => now(), 'seen' => now()]);
        session()->put('device', $id);
        self::log('login', $id);
        $choices = self::choices($user);
        $grant = $choices->count() === 1 ? $choices->first() : null;
        if ($demo && ! $grant) {
            $grant = $choices->firstWhere('site', 'TRP-01') ?? $choices->firstWhere('site', null);
        }

        return self::select($grant);
    }

    public static function select(?object $grant)
    {
        session()->regenerate(true);
        session()->put('grant', $grant?->id);
        session()->put('context', Str::random(32));
        Inertia::clearHistory();
        if ($grant) {
            self::log('context', $grant->id);
        }

        return redirect($grant ? '/' : '/workspaces');
    }

    public static function end()
    {
        if (auth()->check()) {
            DB::table('staff_sessions')->where('id', session('device'))->where('user_id', auth()->id())->whereNull('revoked')->update(['revoked' => now()]);
        }
        Auth::logout();
        session()->invalidate();
        session()->regenerateToken();
        Inertia::clearHistory();

        return redirect('/login')->header('Clear-Site-Data', '"cache"');
    }
}
