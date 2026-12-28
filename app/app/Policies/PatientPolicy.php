<?php

namespace App\Policies;

use App\Models\Patient;
use App\Models\User;

class PatientPolicy
{
    public function view(User $user, Patient $patient): bool
    {
        $grant = request()->attributes->get('grant');

        return $user->is(auth()->user()) && $grant?->role === 'HO' && $grant->site === $patient->facility;
    }

    public function update(User $user, Patient $patient): bool
    {
        return $this->view($user, $patient);
    }
}
