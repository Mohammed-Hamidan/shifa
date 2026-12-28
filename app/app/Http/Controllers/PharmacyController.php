<?php

namespace App\Http\Controllers;

use App\Support\Pharmacy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;

class PharmacyController extends Controller
{
    private function grant(string $mode = 'view')
    {
        $g = request()->attributes->get('grant');
        abort_unless(match ($mode) {
            'sign' => $g->role === 'HO' && $g->clinical_sign,'stock' => $g->role === 'PH',default => in_array($g->role, ['HO', 'PH'], true)
        }, 403);

        return $g;
    }

    private function patient(string $id)
    {
        return DB::table('patients')->where('facility', $this->grant()->site)->where('id', $id)->firstOrFail(['id', 'reference', 'alias']);
    }

    private function drug(string $id)
    {
        return DB::table('medicines')->where('site', $this->grant()->site)->where('id', $id)->lockForUpdate()->firstOrFail();
    }

    private function audit(string $patient, string $action, string $rx): void
    {
        DB::table('chart_events')->insert(compact('action') + ['patient_id' => $patient, 'target' => $rx, 'actor' => auth()->id(), 'site' => $this->grant()->site, 'created_at' => now()]);
    }

    public function index(?string $patient = null)
    {
        $g = $this->grant();
        $today = today()->toDateString();
        $ph = $g->role === 'PH';
        abort_if($ph && $patient, 403);
        $person = $patient ? $this->patient($patient) : null;
        $products = Pharmacy::catalog($g->site);
        $directory = $g->clinical_sign && ! $patient ? DB::table('patients')->where('facility', $g->site)->orderBy('reference')->get(['id', 'reference', 'alias']) : [];
        $scripts = Pharmacy::pending($g->site)->join('users as u', 'u.id', '=', 'r.author')->leftJoin('users as c', 'c.id', '=', 'r.closed_by')->when($patient, fn ($q) => $q->where('r.patient_id', $patient))->latest('r.created_at')->get(['r.id', 'r.code', 'r.quantity', 'r.instructions', 'r.status', 'r.created_at', 'r.valid_until', 'r.reason', 'r.closed_at', 'r.medicine_id', 'r.patient_id', 'u.handle as signer', 'c.handle as closer', 'p.reference']);
        $items = $products->keyBy('id');
        foreach ($scripts as $rx) {
            if ($ph) {
                unset($rx->patient_id);
            }
            if ($rx->status === 'pending' && $rx->valid_until < $today) {
                $rx->status = 'expired';
            }
            $rx->plan = $ph && $rx->status === 'pending' ? Pharmacy::plan($items[$rx->medicine_id]->lots, $rx->quantity) : [];
        }
        $moves = $ph ? DB::table('stock_moves as s')->join('stock_lots as l', 'l.id', '=', 's.lot_id')->join('medicines as m', 'm.id', '=', 'l.medicine_id')->join('users as u', 'u.id', '=', 's.actor')->leftJoin('prescriptions as r', 'r.id', '=', 's.prescription_id')->where('m.site', $g->site)->orderByDesc('s.id')->get(['s.id', 's.kind', 's.delta', 's.remaining', 's.created_at', 's.reason', 'm.sku', 'l.batch', 'u.handle', 'r.code']) : [];
        if (! $ph) {
            foreach ($products as $item) {
                unset($item->lots);
            }
        }

        return Inertia::render('Pharmacy', compact('products', 'directory', 'person', 'scripts', 'moves', 'today'));
    }

    public function create(Request $r)
    {
        $g = $this->grant('stock');
        $data = $r->validate(['sku' => ['required', 'string', 'regex:/^[A-Za-z0-9_-]{2,30}$/'], 'name' => 'required|string|max:90', 'unit' => 'required|string|max:30', 'minimum' => 'required|integer|min:0|max:1000000']);
        $data['sku'] = strtoupper($data['sku']);
        Pharmacy::check(! DB::table('medicines')->where('site', $g->site)->where('sku', $data['sku'])->exists(), 'duplicate');
        DB::table('medicines')->insert($data + ['id' => (string) Str::uuid(), 'site' => $g->site, 'creator' => auth()->id(), 'created_at' => now()]);

        return redirect('/pharmacy?tab=stock');
    }

    public function receive(Request $r, string $id)
    {
        $this->grant('stock');
        $this->drug($id);
        $data = $r->validate(['batch' => ['required', 'string', 'regex:/^[A-Za-z0-9_-]{1,40}$/'], 'expiry' => 'required|date_format:Y-m-d|after_or_equal:today', 'quantity' => 'required|integer|min:1|max:1000000']);
        $data['batch'] = strtoupper($data['batch']);
        Pharmacy::receive($id, $data, auth()->id());

        return redirect('/pharmacy?tab=stock');
    }

    public function remove(Request $r, string $id)
    {
        $g = $this->grant('stock');
        $lot = DB::table('stock_lots')->whereIn('medicine_id', DB::table('medicines')->select('id')->where('site', $g->site))->where('id', $id)->lockForUpdate()->firstOrFail();
        $data = $r->validate(['quantity' => 'required|integer|min:1|max:1000000', 'reason' => 'required|string|max:180', 'balance' => 'required|integer']);
        Pharmacy::check($r->integer('balance') === $lot->balance, 'stock');
        Pharmacy::deduct($lot, $data['quantity'], null, $data['reason']);

        return redirect('/pharmacy?tab=lots');
    }

    public function prescribe(Request $r, string $patient)
    {
        $this->grant('sign');
        $this->patient($patient);
        $data = $r->validate(['medicine_id' => 'required|uuid', 'quantity' => 'required|integer|min:1|max:1000000', 'instructions' => 'required|string|max:1000', 'valid_until' => 'required|date_format:Y-m-d|after_or_equal:today']);
        $this->drug($data['medicine_id']);
        $id = (string) Str::uuid();
        DB::table('prescriptions')->insert($data + ['id' => $id, 'code' => 'RX-'.strtoupper(Str::random(10)), 'patient_id' => $patient, 'author' => auth()->id(), 'created_at' => now()]);
        $this->audit($patient, 'prescribed', $id);

        return redirect('/pharmacy/'.$patient);
    }

    public function close(Request $r, string $id, string $action)
    {
        $dispense = $action === 'dispense';
        $g = $this->grant($dispense ? 'stock' : 'sign');
        $rx = Pharmacy::pending($g->site)->where('r.id', $id)->lockForUpdate()->firstOrFail(['r.*']);
        Pharmacy::check($rx->status === 'pending' && $rx->valid_until >= today()->toDateString(), 'stale');
        $status = $dispense ? 'dispensed' : 'cancelled';
        $reason = null;
        if ($dispense) {
            abort_if($rx->author === auth()->id(), 403);
            $lots = DB::table('stock_lots')->where('medicine_id', $rx->medicine_id)->orderBy('expiry')->orderBy('batch')->lockForUpdate()->get()->keyBy('id');
            $plan = Pharmacy::plan($lots, $rx->quantity);
            Pharmacy::check($plan !== [] && $plan === $r->input('plan'), 'stock');
            foreach ($plan as $part) {
                Pharmacy::deduct($lots[$part['id']], $part['quantity'], $id);
            }
        } else {
            $reason = $r->validate(['reason' => 'required|string|max:180'])['reason'];
        }
        Pharmacy::check(DB::table('prescriptions')->where('id', $id)->where('status', 'pending')->update(compact('status','reason') + ['closed_by' => auth()->id(), 'closed_at' => now()]) === 1, 'stale');
        $this->audit($rx->patient_id,$status,$id);

        return redirect($dispense ? '/pharmacy' : '/pharmacy/'.$rx->patient_id);
    }
}
