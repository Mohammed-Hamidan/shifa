<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['consultations', 'chart_files', 'lab_orders', 'chart_events'] as $name) {
            Schema::create($name, function (Blueprint $t) use ($name) {
                if ($name === 'chart_events') {
                    $t->id();
                } else {
                    $t->uuid('id')->primary();
                }
                $t->foreignUuid('patient_id')->constrained();
                $t->string('site');
                $t->foreignId('actor')->constrained('users');
                $t->timestamp('created_at');
                $t->index(['site', 'patient_id']);
                if ($name === 'consultations') {
                    foreach (['history', 'findings', 'assessment', 'plan'] as $field) {
                        $t->text($field);
                    }
                } elseif ($name === 'chart_files') {
                    $t->string('title');
                    $t->string('mime');
                    $t->integer('bytes');
                    $t->longText('payload');
                    $t->timestamp('archived_at')->nullable();
                } elseif ($name === 'lab_orders') {
                    $t->string('code')->unique();
                    $t->string('test');
                    $t->string('sample');
                    $t->string('specimen')->nullable()->unique();
                    $t->string('status')->default('ordered');
                    $t->integer('revision')->default(1);
                    $t->text('result')->nullable();
                    $t->foreignId('technician')->nullable()->constrained('users');
                    $t->timestamp('verified_at')->nullable();
                } else {
                    $t->string('action');
                    $t->uuid('target')->index();
                    $t->text('detail')->nullable();
                }
            });
        }
    }

    public function down(): void
    {
        foreach (['chart_events', 'lab_orders', 'chart_files', 'consultations'] as $name) {
            Schema::dropIfExists($name);
        }
    }
};
