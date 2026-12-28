<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('referrals', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('code')->unique();
            $t->foreignUuid('patient_id')->constrained();
            $t->foreignUuid('active_patient')->nullable()->unique()->constrained('patients');
            foreach (['origin', 'destination'] as $field) {
                $t->string($field);
                $t->foreign($field)->references('code')->on('facilities');
                $t->index([$field]);
            }
            $t->foreignId('sender')->constrained('users');
            $t->string('kind');
            $t->string('status')->default('requested');
            $t->integer('revision')->default(1);
            $t->text('reason');
            $t->date('follow_date')->nullable();
            $t->timestamps();
        });
        Schema::create('referral_events', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('referral_id')->constrained();
            $t->foreignId('actor')->constrained('users');
            $t->string('site');
            $t->string('action');
            $t->text('note')->nullable();
            $t->timestamp('created_at');
        });
        Schema::create('episode_transfers', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('episode_id')->constrained();
            $t->foreignUuid('referral_id')->constrained();
            $t->string('origin');
            $t->foreignId('officer')->constrained('users');
            $t->timestamp('created_at');
            $t->unique(['episode_id', 'referral_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('episode_transfers');
        Schema::dropIfExists('referral_events');
        Schema::dropIfExists('referrals');
    }
};
