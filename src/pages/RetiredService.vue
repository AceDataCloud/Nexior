<template>
  <main class="mx-auto max-w-xl p-8">
    <p class="mb-4">{{ $t('common.message.serviceRetired') }}</p>
    <router-link class="text-primary underline" to="/console/usages">{{ $t('application.button.usage') }}</router-link>
  </main>
</template>
