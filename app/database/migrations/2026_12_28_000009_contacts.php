<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('case_contacts', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('episode_id')->constrained('episodes');
            $t->string('site');
            $t->foreign('site')->references('code')->on('facilities');
            $t->string('code')->unique();
            $t->string('token');
            $t->unique(['episode_id', 'token']);
            $t->string('setting');
            $t->string('status');
            $t->date('due')->nullable();
            $t->integer('revision');
            $t->timestamp('created_at');
            $t->index(['site', 'created_at']);
        });
        Schema::create('contact_events', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('contact_id')->constrained('case_contacts');
            $t->integer('revision');
            $t->unique(['contact_id', 'revision']);
            $t->string('site');
            $t->foreignId('actor')->constrained('users');
            $t->string('action');
            $t->string('status');
            $t->date('due')->nullable();
            $t->text('note')->nullable();
            $t->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contact_events');
        Schema::dropIfExists('case_contacts');
    }
};
