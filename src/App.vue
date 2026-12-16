<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { useAuthStore } from './stores/auth.js';
import AuthPage from './pages/AuthPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
const auth = useAuthStore();
const error = ref('');
const expired = ref(false);
const unauthorized = () => {
  auth.reset();
  expired.value = true;
};
onMounted(async () => {
 window.addEventListener('taskflow:unauthorized', unauthorized);
 try { await auth.restore(); }
 catch (e) { error.value = e.message; }
});
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized));
</script>
<template>
 <f7-app name="TaskFlow" theme="auto">
   <f7-view main>
    <f7-page>
      <f7-navbar title="TaskFlow" />
      <f7-block v-if="!auth.ready">Перевірка сесії…</f7-block>
      <f7-block v-else-if="error">
       {{ error }}. Оновіть сторінку після відновлення мережі.
      </f7-block>
      <SecureWorkspace v-else-if="auth.authenticated" :key="auth.user.id" />
      <div v-else>
          <f7-block v-if="expired">Сесію завершено. Увійдіть повторно.</f7-block>
          <AuthPage @success="expired = false" />
        </div>
    </f7-page>
   </f7-view>
 </f7-app>
</template>

<style>
.page-content { color: #172842; padding-bottom: 36px; }
.page-content > .block, .page-content > .list, .page-content > div > .block,
.page-content .block-title { max-width: 740px; margin: 18px auto; box-sizing: border-box; }
.page-content .block-title { padding: 0 18px; font-size: 20px; }
.page-content .block { border-radius: 14px; background: white; padding: 18px; }
.page-content fieldset { border: none; padding: 0; min-width: 0; }
.page-content label { display: block; font-weight: 600; }
.page-content label :is(input, select, textarea) {
  display: block; width: 100%; margin-top: 5px; padding: 9px; color: #172842;
  background: #f5f8fc; border-radius: 7px; border: 1px solid #b7c8d9; font-weight: 400;
}
.page-content .button { margin: 6px 0; text-transform: none; }
.page-content [role=alert] { color: #a31b32; }
.page-content .item-after { flex-wrap: wrap; }
</style>
