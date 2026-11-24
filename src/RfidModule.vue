<script setup lang="ts">
import { moduleNames } from './simulation'
import type { Module } from './simulation'
defineProps<{ kind: Module; powered: boolean }>()
</script>

<template>
  <div class="rfid-board" :class="'rfid-board-' + kind" aria-hidden="true">
    <span class="rfid-board-title">{{ moduleNames[kind] }}</span>
    <i class="rfid-buzzer"></i><i class="rfid-led" :class="{ lit: powered }"></i>
    <div class="rfid-controller"><i></i><i></i><i></i></div>
    <div v-if="kind === 'low'" class="rfid-coil"><span>125K ANTENNA</span></div>
    <div v-else-if="kind === 'reader'" class="rfid-antenna"><span>13.56M ANTENNA</span><b>)))</b></div>
    <div v-else-if="kind === 'uhf'" class="rfid-uhf"><i></i></div>
    <div v-else-if="kind === 'fingerprint'" class="rfid-fingerprint"><i></i></div>
    <div v-else-if="kind === 'barcode'" class="rfid-barcode"><i></i></div>
    <div v-else-if="kind === 'activeReader'" class="rfid-radio"><i></i></div>
    <div v-else class="rfid-battery"></div>
    <div class="rfid-pins"></div><div class="rfid-points">● ● ● ● ● ●</div>
    <div class="rfid-buttons">▣　▣</div>
  </div>
</template>
