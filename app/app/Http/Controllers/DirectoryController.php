<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\Access;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class DirectoryController extends Controller
{
    private function check(bool $ok, string $code = 'unavailable'): void
    {
        if (! $ok) {
            throw ValidationException::withMessages(['access' => $code]);
        }
    }

    public function demo(Request $r)
    {
        abort_unless(app()->environment('local', 'testing'), 404);
        $handle = $r->input('handle', 'officer');
        abort_unless(in_array($handle, ['officer', 'admin', 'reviewer', 'regional', 'national', 'manager', 'clinician', 'patient', 'analyst', 'lab', 'pharmacist'], true), 403);
        $user = User::where('handle', $handle)->where('enabled', true)->first();
        $this->check((bool) $user, 'disabled');

        return Access::begin($user, true);
    }

    public function login(Request $r)
    {
        $r->validate(['handle' => 'required|string|max:30', 'password' => 'required|string|max:72']);
        $user = User::where('handle', strtolower($r->handle))->where('enabled', true)->first();
        $this->check($user && Hash::check($r->password, $user->password), 'credentials');

        return Access::begin($user);
    }

    public function activate(Request $r)
    {
        $r->validate(['token' => 'required|string|size:32', 'password' => 'required|string|min:12|max:72']);

        return DB::transaction(function () use ($r) {
            $a = DB::table('assignments')->where('state', 'invited')->where('invitation', hash('sha256', $r->token))
                ->where('expires', '>', now())->where('ends', '>', today()->toDateString())->lockForUpdate()->first();
            $this->check($a && $this->available($a->site) && ! User::where('handle', $a->handle)->exists(), 'expired');
            $user = new User;
            $user->forceFill(['name' => $a->handle, 'handle' => $a->handle, 'email' => $a->handle.'@local.invalid', 'password' => $r->password])->save();
            DB::table('assignments')->where('id', $a->id)->update(['user_id' => $user->id, 'state' => 'active', 'invitation' => null, 'updated_at' => now()]);
            $out = Access::begin($user->refresh());
            Access::log('activated', $a->id);

            return $out;
        });
    }

    public function switch(Request $r)
    {
        $r->validate(['grant' => 'required|uuid']);
        $grant = $r->attributes->get('choices')->firstWhere('id', $r->grant);
        abort_unless($grant, 403);

        return Access::select($grant);
    }

    public function home(Request $r, WorkspaceController $workspace)
    {
        $g = $r->attributes->get('grant');
        if ($g->role === 'PH') {
            return app(PharmacyController::class)->index();
        }
        if ($g->role === 'LT') {
            return app(ClinicalController::class)->index();
        }
        if ($g->role === 'DA') {
            return app(ReportController::class)->index($r);
        }
        if ($g->role === 'NM' && $r->is('/') && ! session('stay_directory')) {
            return app(AnalyticsController::class)($r);
        }
        if ($g->role === 'PT') {
            return app(TreatmentController::class)->portal($r);
        }
        if ($g->role === 'HO') {
            return $workspace->overview();
        }
        $props = ['today' => today()->toDateString()];
        $sites = DB::table('facilities')->orderBy('code');
        $requests = DB::table('assignments')->whereNotNull('site')->where('role', '!=', 'PT')->orderByDesc('created_at')
            ->selectRaw("CASE WHEN state = 'invited' AND expires <= ? THEN 1 ELSE 0 END AS expired", [now()])
            ->addSelect('id', 'role', 'site', 'handle', 'state', 'starts', 'ends', 'sponsor', 'expires', 'clinical_sign');
        if ($g->role === 'RC') {
            $sites->where('region', $g->region);
        }
        if ($g->role === 'FM') {
            $sites->where('code', $g->site);
            $requests->where('site', $g->site);
            $props['schedule'] = DB::table('visits')->join('patients', 'patients.id', '=', 'visits.patient_id')
                ->where('facility', $g->site)->whereBetween('visit_date', [today()->toDateString(), today()->addDays(6)->toDateString()])
                ->where('status', 'scheduled')->selectRaw('visit_date, count(*) as total')->groupBy('visit_date')->orderBy('visit_date')->get();
        }
        if (in_array($g->role, ['SA', 'FM'])) {
            $props['assignments'] = $requests->get();
            $props['actor'] = $r->user()->id;
        }
        if ($g->role === 'SA') {
            $props['users'] = User::whereNotNull('handle')->orderBy('handle')->get(['id', 'handle', 'enabled']);
            $props['devices'] = DB::table('staff_sessions')->join('users', 'users.id', '=', 'staff_sessions.user_id')
                ->whereNull('revoked')->where('seen', '>=', now()->subMinutes(config('session.lifetime')))
                ->orderByDesc('seen')->get(['staff_sessions.id', 'users.handle', 'started', 'seen']);
            $props['events'] = DB::table('access_events')->join('users', 'users.id', '=', 'access_events.actor')
                ->orderByDesc('access_events.id')->limit(30)->get(['handle', 'action', 'target', 'reason', 'access_events.created_at']);
        }

        return Inertia::render('Directory', $props + ['sites' => $sites->get()]);
    }

    private function available(string $site): bool
    {
        return DB::table('facilities')->where('code', $site)->where('state', 'active')->where('opens', '<=', today()->toDateString())->exists();
    }

    public function change(Request $r, string $action)
    {
        $g = $r->attributes->get('grant');
        $roles = ['propose' => ['RC'], 'approve' => ['NM'], 'return' => ['NM'], 'retire' => ['NM'],
            'request' => ['FM', 'SA'], 'accept' => ['SA'], 'reject' => ['SA'], 'revoke' => ['SA'],
            'disable' => ['SA'], 'enable' => ['SA'], 'signout' => ['SA'], 'disconnect' => ['SA']];
        abort_unless(in_array($g->role, $roles[$action] ?? [], true), 403);
        $reason = null;
        if (! in_array($action, ['propose', 'request'])) {
            $reason = $r->validate(['reason' => 'required|string|min:3|max:120'])['reason'];
        }
        $actor = $r->user()->id;
        $day = today()->toDateString();
        $target = $r->input('target');
        if (in_array($action, ['approve', 'return', 'retire'])) {
            $r->validate(['target' => 'required|string|max:14']);
        }
        if (in_array($action, ['accept', 'reject', 'revoke', 'disconnect'])) {
            $r->validate(['target' => 'required|uuid']);
        }
        if ($action === 'propose') {
            $r->merge(['code' => strtoupper((string) $r->code)]);
            $fields = $r->validate(['code' => ['required', 'regex:/^[A-Z]{2,6}-[0-9]{2,6}$/', 'unique:facilities,code'],
                'en' => 'required|string|max:70', 'ar' => 'required|string|max:70', 'service' => 'required|in:clinic,hospital', 'opens' => 'required|date_format:Y-m-d|after_or_equal:today']);
            $target = $fields['code'];
            DB::table('facilities')->insert($fields + ['region' => $g->region, 'proposer' => $actor, 'created_at' => now(), 'updated_at' => now()]);
        } elseif (in_array($action, ['approve', 'return', 'retire'])) {
            $site = DB::table('facilities')->where('code', $target)->lockForUpdate()->first();
            $this->check($site && $site->proposer !== $actor && $site->state === ($action === 'retire' ? 'active' : 'draft'));
            if ($action === 'retire') {
                $this->check(! DB::table('patients')->where('facility', $target)->exists(), 'occupied');
                $outstanding = DB::table('assignments')->where('site', $target)->where('ends', '>', $day)
                    ->where(fn ($q) => $q->whereIn('state', ['active', 'pending'])->orWhere(fn ($q) => $q->where('state', 'invited')->where('expires', '>', now())));
                $this->check(! $outstanding->exists(), 'staffed');
            }
            DB::table('facilities')->where('code', $target)->update(['state' => ['approve' => 'active', 'return' => 'returned', 'retire' => 'retired'][$action], 'reviewer' => $actor, 'updated_at' => now()]);
        } elseif ($action === 'request') {
            $fields = $r->validate(['handle' => ['required', 'regex:/^[a-z][a-z0-9_]{2,29}$/'], 'role' => 'required|in:HO,FM,LT,PH',
                'site' => 'required|string|max:14', 'starts' => 'required|date_format:Y-m-d|after_or_equal:today', 'ends' => 'required|date_format:Y-m-d|after:starts']);
            abort_if($g->role === 'FM' && ($fields['site'] !== $g->site || $fields['role'] !== 'HO'), 403);
            $this->check($this->available($fields['site']));
            $user = User::where('handle', $fields['handle'])->first();
            $this->check(! $user || ($user->enabled && $user->handle !== 'patient' && $user->id !== $actor && ! DB::table('assignments')->where('user_id', $user->id)->whereNull('site')->exists()));
            $overlap = DB::table('assignments')->where('handle', $fields['handle'])->where('ends', '>', $day)
                ->where(fn ($q) => $q->whereIn('state', ['active', 'pending'])->orWhere(fn ($q) => $q->where('state', 'invited')->where('expires', '>', now())));
            if ($user) {
                $overlap->where('site', $fields['site'])->where('role', $fields['role'])->where('starts', '<', $fields['ends'])->where('ends', '>', $fields['starts']);
            }
            $this->check(! $overlap->exists(), 'overlap');
            $target = Str::uuid()->toString();
            DB::table('assignments')->insert($fields + ['id' => $target, 'user_id' => $user?->id, 'sponsor' => $actor, 'created_at' => now(), 'updated_at' => now()]);
        } elseif (in_array($action, ['accept', 'reject', 'revoke'])) {
            $a = DB::table('assignments')->where('id', $target)->whereNotNull('site')->lockForUpdate()->first();
            $this->check($a && ($action === 'revoke' ? in_array($a->state, ['active', 'invited']) : $a->state === 'pending'));
            abort_if($a->user_id === $actor || ($action !== 'revoke' && $a->sponsor === $actor), 403);
            $update = ['updated_at' => now(), 'state' => $action === 'reject' ? 'rejected' : 'revoked', 'invitation' => null];
            if ($action !== 'revoke') {
                $update['reviewer'] = $actor;
            }
            if ($action === 'accept') {
                $sponsor = User::whereKey($a->sponsor)->where('enabled', true)->first();
                $this->check($sponsor && Access::choices($sponsor)->contains(fn ($v) => $v->role === 'SA' || ($v->role === 'FM' && $v->site === $a->site)));
                $this->check($this->available($a->site) && $a->ends > $day);
                if ($a->user_id) {
                    $this->check(User::whereKey($a->user_id)->where('enabled', true)->exists());
                    $update['state'] = 'active';
                } else {
                    $token = Str::random(32);
                    $update['state'] = 'invited';
                    $update['invitation'] = hash('sha256', $token);
                    $update['expires'] = now()->addDay();
                    Inertia::flash('issued', $token);
                }
            }
            DB::table('assignments')->where('id', $target)->update($update);
        } elseif ($action === 'disconnect') {
            $this->check((bool) DB::table('staff_sessions')->where('id', $target)->whereNull('revoked')->update(['revoked' => now()]));
        } else {
            $r->validate(['target' => 'required|integer']);
            $user = User::findOrFail($target);
            abort_if($actor === $user->id || in_array($user->handle, ['admin', 'reviewer', 'regional', 'national']), 403);
            if ($action !== 'signout') {
                $user->enabled = $action === 'enable';
                $user->save();
            }
            if ($action !== 'enable') {
                DB::table('staff_sessions')->where('user_id', $user->id)->whereNull('revoked')->update(['revoked' => now()]);
            }
        }
        Access::log($action, (string) $target, $reason);

        return redirect('/')->with('stay_directory', true);
    }
}
