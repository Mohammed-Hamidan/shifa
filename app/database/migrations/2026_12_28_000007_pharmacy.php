<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('medicines', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('site');
            $t->string('sku');
            $t->string('name');
            $t->string('unit');
            $t->unsignedInteger('minimum');
            $t->foreignId('creator')->constrained('users');
            $t->timestamp('created_at');
            $t->unique(['site', 'sku']);
        });
        Schema::create('stock_lots', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('medicine_id')->constrained();
            $t->string('batch');
            $t->date('expiry');
            $t->unsignedInteger('balance');
            $t->unique(['medicine_id', 'batch']);
        });
        Schema::create('prescriptions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('code')->unique();
            $t->foreignUuid('medicine_id')->constrained();
            $t->foreignUuid('patient_id')->constrained();
            $t->foreignId('author')->constrained('users');
            $t->unsignedInteger('quantity');
            $t->text('instructions');
            $t->date('valid_until');
            $t->timestamp('created_at');
            $t->string('status')->default('pending');
            $t->timestamp('closed_at')->nullable();
            $t->foreignId('closed_by')->nullable()->constrained('users');
            $t->string('reason')->nullable();
        });
        Schema::create('stock_moves', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('lot_id')->constrained('stock_lots');
            $t->foreignUuid('prescription_id')->nullable()->constrained();
            $t->foreignId('actor')->constrained('users');
            $t->string('kind');
            $t->integer('delta');
            $t->unsignedInteger('remaining');
            $t->string('reason')->nullable();
            $t->timestamp('created_at');
            $t->unique(['lot_id', 'prescription_id']);
        });
    }

    public function down(): void
    {
        foreach (['stock_moves', 'prescriptions', 'stock_lots', 'medicines'] as $name) {
            Schema::dropIfExists($name);
        }
    }
};
