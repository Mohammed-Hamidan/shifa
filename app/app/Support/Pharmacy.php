<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class Pharmacy
{
    public static function check(bool $ok, string $error): void
    {
        if (! $ok) {
            throw ValidationException::withMessages(['pharmacy' => $error]);
        }
    }

    public static function catalog(string $site)
    {
        $lots = DB::table('stock_lots as l')->join('medicines as m', 'm.id', '=', 'l.medicine_id')->where('m.site', $site)->orderBy('expiry')->orderBy('batch')->get(['l.*'])->groupBy('medicine_id');

        return DB::table('medicines')->where('site', $site)->orderBy('sku')->get(['id', 'name', 'sku', 'unit', 'minimum'])->map(function ($m) use ($lots) {
            $m->lots = $lots->get($m->id, collect());
            $usable = $m->lots->where('expiry', '>=', today()->toDateString());
            $m->available = $usable->sum('balance');
            $m->low = $m->available <= $m->minimum;
            foreach ($m->lots as $l) {
                $l->flag = $l->balance === 0 ? 'empty' : ($l->expiry < today()->toDateString() ? 'expired' : ($l->expiry <= today()->addDays(30)->toDateString() ? 'soon' : 'usable'));
            }

            return $m;
        });
    }

    public static function pending(string $site)
    {
        return DB::table('prescriptions as r')->join('medicines as m', 'r.medicine_id', '=', 'm.id')->join('patients as p', 'r.patient_id', '=', 'p.id')->where('m.site', $site)->where('p.facility', $site);
    }

    public static function plan($lots, int $quantity): array
    {
        $parts = [];
        foreach ($lots as $lot) {
            if (! $lot->balance || $lot->expiry < today()->toDateString()) {
                continue;
            }
            $take = min($lot->balance, $quantity);
            $parts[] = ['id' => $lot->id, 'batch' => $lot->batch, 'expiry' => $lot->expiry, 'quantity' => $take];
            $quantity -= $take;
            if (! $quantity) {
                return $parts;
            }
        }

        return [];
    }

    public static function receive(string $medicine, array $data, int $actor): void
    {
        self::check(! DB::table('stock_lots')->where('medicine_id', $medicine)->where('batch', $data['batch'])->exists(), 'duplicate');
        $id = (string) Str::uuid();
        DB::table('stock_lots')->insert(['id' => $id, 'medicine_id' => $medicine, 'batch' => $data['batch'], 'expiry' => $data['expiry'], 'balance' => $data['quantity']]);
        self::movement($id, $actor, 'receipt', $data['quantity'], $data['quantity']);
    }

    private static function movement(string $id, int $actor, string $kind, int $delta, int $remaining, ?string $rx = null, ?string $reason = null): void
    {
        DB::table('stock_moves')->insert(compact('actor', 'kind', 'delta', 'remaining', 'reason') + ['lot_id' => $id, 'prescription_id' => $rx, 'created_at' => now()]);
    }

    public static function deduct(object $lot, int $amount, ?string $rx, ?string $reason = null): void
    {
        self::check(DB::table('stock_lots')->where('id', $lot->id)->where('balance', $lot->balance)->where('balance', '>=', $amount)->decrement('balance', $amount) === 1, 'stock');
        self::movement($lot->id,auth()->id(),$rx ? 'dispense' : 'remove',-$amount,$lot->balance - $amount,$rx,$reason);
    }
}
