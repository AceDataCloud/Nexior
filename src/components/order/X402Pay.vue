<template>
  <el-dialog :model-value="visible" :title="$t('order.title.x402')" :width="dialogWidth" top="8vh" class="x402-dialog">
    <section class="x402-content">
      <header class="x402-intro">
        <el-icon :size="20" class="x402-intro-icon"
          ><credit-card :size="'1em' as any" aria-hidden="true" focusable="false"
        /></el-icon>
        <p class="x402-intro-text">{{ $t('order.message.x402IntroShort') }}</p>
      </header>
      <el-alert
        v-if="paymentError"
        :type="paymentError.severity"
        :title="paymentError.title"
        :closable="false"
        show-icon
        role="alert"
        class="x402-alert x402-payment-error"
      >
        <template #default>
          <p>{{ paymentError.description }}</p>
          <p v-if="paymentError.safety" class="x402-error-safety">{{ paymentError.safety }}</p>
          <p>{{ paymentError.nextStep }}</p>
          <code class="x402-error-code">{{ paymentError.technicalCode }}</code>
        </template>
      </el-alert>
      <section class="x402-wallet">
        <div class="x402-wallet-head">
          <div class="x402-network">
            <span class="x402-network-label">{{ $t('order.message.x402IntegrationNetworkLabel') }}</span>
            <el-radio-group v-model="selectedNetwork" class="x402-network-group">
              <el-radio-button v-for="option in networkOptions" :key="option.network" :label="option.network">
                {{ option.label }}
              </el-radio-button>
            </el-radio-group>
          </div>
        </div>

        <el-alert
          v-if="selectedNetworkResolved === 'solana' && !selectedRequirements && !requirementsLoading"
          type="info"
          :closable="false"
          class="x402-alert"
          :description="$t('order.message.x402SolanaNotEnabled')"
        />
        <div v-if="!selectedRequirements && !requirementsLoading" class="x402-requirements-actions">
          <el-button link type="primary" size="small" @click="maybeLoadRequirements(true)">
            {{ $t('common.button.refresh') }}
          </el-button>
        </div>

        <template v-if="isSolanaNetwork">
          <div class="x402-wallet-card">
            <div class="x402-wallet-card-head">
              <span class="x402-wallet-card-title">{{ $t('order.message.x402WalletTitleSolana') }}</span>
              <status-badge v-if="solanaConnected" class="x402-wallet-card-tag" tone="success">{{
                $t('order.message.x402WalletConnected')
              }}</status-badge>
            </div>
            <div v-if="solanaConnected && selectedSolanaWalletName" class="x402-wallet-card-sub x402-wallet-name">
              <img
                v-if="selectedSolanaWalletIcon"
                class="wallet-list-icon"
                :src="selectedSolanaWalletIcon"
                :alt="selectedSolanaWalletName"
              />
              <span>{{ selectedSolanaWalletName }}</span>
            </div>
            <div v-if="solanaConnected && solanaAddress" class="x402-wallet-card-sub">
              {{ solanaAddress.substring(0, 10) }}...{{ solanaAddress.substring(solanaAddress.length - 10) }}
            </div>
            <div class="x402-wallet-card-actions">
              <el-button v-if="!solanaConnected" type="primary" @click="solanaWalletModalVisible = true">
                {{ $t('order.message.x402ConnectWallet') }}
              </el-button>
              <template v-else>
                <el-button @click="disconnectSolanaWallet">{{ $t('coin.button.disconnect') }}</el-button>
              </template>
            </div>
          </div>
          <details v-if="showSolanaFunding" class="x402-funding">
            <summary>{{ $t('order.message.x402SolanaFunding') }}</summary>
            <p>{{ $t('order.message.x402SolanaFundingNotice') }}</p>
            <a
              href="https://www.bitpont.com/swap/sol/usdc/#swap-workspace"
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              >SOL → USDC · Solana</a
            >
            <a
              href="https://www.bitpont.com/bridge/base/usdc/solana/usdc/#bridgeTicket"
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              >USDC · Base → Solana</a
            >
            <a
              href="https://www.bitpont.com/bridge/arbitrum/usdc/solana/usdc/#bridgeTicket"
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              >Arbitrum USDC → Solana</a
            >
            <a
              href="https://www.bitpont.com/bridge/evm-56/usdc/solana/usdc/#bridgeTicket"
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              >Binance-Peg USDC on BNB Smart Chain → Solana</a
            >
          </details>
          <div class="x402-actions">
            <el-button
              type="primary"
              :disabled="!solanaConnected || !solanaAddress || !requirementsAvailable"
              :loading="signing || paying"
              @click="onPayWithSolanaWallet"
            >
              {{ $t('order.message.x402WalletPayCta') }}
            </el-button>
          </div>
        </template>

        <template v-else>
          <div class="x402-wallet-card">
            <div class="x402-wallet-card-head">
              <span class="x402-wallet-card-title">{{ $t('order.message.x402WalletTitleEvm') }}</span>
              <status-badge v-if="evmConnected" class="x402-wallet-card-tag" tone="success">{{
                $t('order.message.x402WalletConnected')
              }}</status-badge>
            </div>
            <div v-if="evmConnected && selectedEvmWalletName" class="x402-wallet-card-sub x402-wallet-name">
              <img
                v-if="selectedEvmWalletIcon"
                class="wallet-list-icon"
                :src="selectedEvmWalletIcon"
                :alt="selectedEvmWalletName"
              />
              <span>{{ selectedEvmWalletName }}</span>
            </div>
            <div v-if="evmConnected && evmAddress" class="x402-wallet-card-sub">
              {{ evmAddress.substring(0, 10) }}...{{ evmAddress.substring(evmAddress.length - 10) }}
            </div>
            <div class="x402-wallet-card-actions">
              <el-button v-if="!evmConnected" type="primary" @click="openEvmWalletModal">
                {{ $t('order.message.x402ConnectWallet') }}
              </el-button>
              <template v-else>
                <el-button @click="disconnectEvmWallet">{{ $t('coin.button.disconnect') }}</el-button>
              </template>
            </div>
          </div>
          <el-alert
            v-if="!hasEvmProvider"
            type="info"
            :closable="false"
            class="x402-alert"
            :description="$t('order.message.x402NoWalletDesc')"
          />
          <el-alert
            v-else-if="networkMismatch"
            type="warning"
            :closable="false"
            show-icon
            class="x402-alert"
            :title="$t('order.message.x402SwitchNetwork', { network: expectedNetworkLabel || expectedNetwork })"
          />
          <div class="x402-actions">
            <template v-if="hasEvmProvider">
              <el-button
                type="primary"
                :disabled="!evmConnected || !requirementsAvailable || networkMismatch"
                :loading="signing || paying"
                @click="onPayWithWallet"
              >
                {{ $t('order.message.x402WalletPayCta') }}
              </el-button>
            </template>
          </div>
        </template>

        <div class="x402-steps">
          <div class="x402-steps-title">{{ $t('order.message.x402StepsTitle') }}</div>
          <ol class="x402-steps-list">
            <li v-for="(step, index) in paymentSteps" :key="index" class="x402-step">
              <span class="x402-step-index">{{ index + 1 }}</span>
              <span class="x402-step-text">{{ step }}</span>
            </li>
          </ol>
        </div>
      </section>
    </section>
  </el-dialog>
  <solana-wallet-picker-dialog
    v-model="solanaWalletModalVisible"
    :wallets="solanaWalletsOrdered"
    :connecting="solanaWalletConnecting"
    @select="onSelectSolanaWallet"
  />
  <el-dialog v-model="evmWalletModalVisible" :title="$t('order.message.x402ConnectWallet')" width="420px" align-center>
    <div class="wallet-list">
      <button
        v-for="wallet in evmWalletsOrdered"
        :key="wallet.id"
        class="wallet-list-item"
        :disabled="evmWalletConnecting"
        @click="onSelectEvmWallet(wallet)"
      >
        <img v-if="wallet.icon" class="wallet-list-icon" :src="wallet.icon" :alt="wallet.name" />
        <span class="wallet-list-name">{{ wallet.name }}</span>
        <span class="wallet-list-status">{{ $t('order.message.x402WalletStatusDetected') }}</span>
      </button>
      <div v-if="evmWalletsOrdered.length === 0" class="text-center text-[13px] text-[var(--el-text-color-regular)]">
        {{ $t('order.message.x402NoWalletDesc') }}
      </div>
    </div>
  </el-dialog>
</template>

<script lang="ts">
import { isX402NetworkEnabled, filterX402Requirements, assertX402NetworkEnabled } from '@/utils/x402/featureGate';
import { StatusBadge } from '@acedatacloud/core/components';
import { PaymentCardIcon as CreditCard } from '@acedatacloud/core/icons/components';
import { defineComponent, nextTick } from 'vue';
import {
  ElAlert,
  ElButton,
  ElMessage,
  ElMessageBox,
  ElDialog,
  ElIcon,
  ElRadioGroup,
  ElRadioButton
} from 'element-plus';

import SolanaWalletPickerDialog from '@/components/common/SolanaWalletPickerDialog.vue';
import { IOrder, OrderState } from '@/models/order';
import { httpClient, orderOperator } from '@/operators';
import { buildEVMPaymentSignatureHeader } from '@/operators/x402';
import { trackWalletConnected, trackX402OrderPaymentStage } from '@/plugins/telemetry';
import { isMobile } from '@/utils';
import {
  evmWalletRailForNetwork,
  getEvmPaymentNetwork,
  paymentNetworkForRail,
  type EvmWalletRail
} from '@/utils/x402/networks';
import { canFundSolanaUsdc } from '@/utils/x402/solanaFunding';
import { buildSolanaX402Header, executeSolanaPayment, SolanaPaymentRequirements } from '@/utils/x402/solana';
import { discoverEvmWallets, type EvmWalletInfo } from '@/utils/x402/evmWallet';
import { resolveX402PaymentError, type X402ErrorPresentation } from '@acedatacloud/core/x402';
import type { PaymentRequirement } from '@acedatacloud/x402-client';

type IEvmWalletInfo = EvmWalletInfo;

interface IData {
  signing: boolean;
  paying: boolean;
  chainId?: string;
  selectedNetwork?: string;
  solanaWalletModalVisible: boolean;
  solanaWalletConnecting: boolean;
  evmWalletModalVisible: boolean;
  evmWalletConnecting: boolean;
  evmWallets: IEvmWalletInfo[];
  selectedEvmWalletId?: string;
  evmAddress?: string;
  requirementsLoading: boolean;
  runtimeRequirementsByNetwork: Record<string, Record<string, any> | undefined>;
  fundingOrderByNetwork: Record<string, string | undefined>;
  requirementsAttemptedByNetwork: Record<string, boolean>;
  paymentError?: X402ErrorPresentation;
}

export default defineComponent({
  name: 'X402PayOrderDialog',
  components: {
    StatusBadge,
    ElDialog,
    ElButton,
    ElAlert,
    ElIcon,
    ElRadioGroup,
    ElRadioButton,
    CreditCard,
    SolanaWalletPickerDialog
  },
  props: {
    modelValue: { type: Object as () => IOrder, required: true },
    session: { type: Object as () => Record<string, any> | undefined, default: undefined },
    visible: { type: Boolean, default: false }
  },
  emits: ['hide', 'update:modelValue'],
  data(): IData {
    return {
      signing: false,
      paying: false,
      chainId: undefined,
      selectedNetwork: undefined,
      solanaWalletModalVisible: false,
      solanaWalletConnecting: false,
      evmWalletModalVisible: false,
      evmWalletConnecting: false,
      evmWallets: [],
      selectedEvmWalletId: undefined,
      evmAddress: undefined,
      requirementsLoading: false,
      runtimeRequirementsByNetwork: {},
      fundingOrderByNetwork: {},
      requirementsAttemptedByNetwork: {},
      paymentError: undefined
    };
  },
  computed: {
    dialogWidth(): string {
      return isMobile() ? '100%' : '680px';
    },
    acceptsList(): Array<Record<string, any>> {
      return filterX402Requirements(this.rawAcceptsList);
    },
    rawAcceptsList(): Array<Record<string, any>> {
      const accepts = this.session?.accepts;
      if (Array.isArray(accepts) && accepts.length > 0) {
        return accepts.filter((x): x is Record<string, any> => Boolean(x && typeof x === 'object'));
      }
      const req = this.paymentRequirements as any;
      if (Array.isArray(req) && req.length > 0) {
        return req.filter((x: any): x is Record<string, any> => Boolean(x && typeof x === 'object'));
      }
      if (req && typeof req === 'object') {
        return [req as Record<string, any>];
      }
      return [];
    },
    selectedNetworkResolved(): string | undefined {
      return String(this.selectedNetwork || this.acceptsList[0]?.network || 'base').toLowerCase();
    },
    selectedRequirements(): Record<string, any> | undefined {
      const selected = String(this.selectedNetworkResolved || '').toLowerCase();
      if (!isX402NetworkEnabled(selected)) return undefined;
      if (!selected) return this.acceptsList[0];
      const runtime = this.runtimeRequirementsByNetwork[selected];
      if (runtime) return runtime;
      const matched = this.acceptsList.find((r) => String(r.network || '').toLowerCase() === selected);
      if (matched) return matched;
      // If the user explicitly selected a network and it's not available, don't fall back to a different chain.
      if (this.selectedNetwork) return undefined;
      return this.acceptsList[0];
    },
    orderMetadata(): Record<string, any> | undefined {
      const metadata = (this.modelValue as Record<string, any> | undefined)?.metadata;
      return metadata && typeof metadata === 'object' ? (metadata as Record<string, any>) : undefined;
    },
    paymentRequirements(): Record<string, any> | undefined {
      const s = this.session?.payment_requirements || this.session?.paymentRequirements;
      if (s && typeof s === 'object') return s as Record<string, any>;
      const x402 = this.orderMetadata?.x402;
      const requirements = x402 && typeof x402 === 'object' ? x402.payment_requirements : undefined;
      return requirements && typeof requirements === 'object' ? (requirements as Record<string, any>) : undefined;
    },
    expectedNetwork(): string | undefined {
      return this.selectedNetworkResolved;
    },
    expectedNetworkLabel(): string | undefined {
      return this.formatNetworkLabel(this.expectedNetwork);
    },
    showSolanaFunding(): boolean {
      const network = this.selectedNetworkResolved || '';
      return Boolean(
        (import.meta.env.VITE_SURFACE ?? 'web') === 'web' &&
        this.visible &&
        this.modelValue?.id &&
        this.modelValue.state === OrderState.PENDING &&
        (network === 'solana' || network === paymentNetworkForRail('solana').toLowerCase()) &&
        (!this.runtimeRequirementsByNetwork[network] || this.fundingOrderByNetwork[network] === this.modelValue.id) &&
        this.solanaConnected &&
        this.solanaAddress &&
        !this.requirementsLoading &&
        !this.signing &&
        !this.paying &&
        !this.paymentError &&
        canFundSolanaUsdc(import.meta.env.VITE_X402_USDC_FUNDING, this.selectedRequirements)
      );
    },
    isSolanaNetwork(): boolean {
      return Boolean(
        String(this.selectedNetworkResolved || '')
          .toLowerCase()
          .startsWith('solana')
      );
    },
    evmRail(): EvmWalletRail {
      return evmWalletRailForNetwork(this.expectedNetwork || '') || 'base';
    },
    expectedChainIdHex(): string | undefined {
      const network = getEvmPaymentNetwork(this.expectedNetwork || '');
      if (network) return network.chainId;
      const mapping: Record<string, string> = {
        base: '0x2105',
        'eip155:8453': '0x2105',
        'base-sepolia': '0x14A34',
        'eip155:84532': '0x14A34',
        ethereum: '0x1',
        sepolia: '0xAA36A7',
        polygon: '0x89',
        arbitrum: '0xA4B1',
        optimism: '0xA',
        bsc: '0x38',
        avalanche: '0xA86A'
      };
      const key = (this.expectedNetwork || '').toLowerCase();
      return mapping[key];
    },
    networkMismatch(): boolean {
      if (this.isSolanaNetwork) return false;
      return Boolean(
        this.evmAddress &&
        this.chainId &&
        this.expectedChainIdHex &&
        this.chainId.toLowerCase() !== this.expectedChainIdHex.toLowerCase()
      );
    },
    hasEvmProvider(): boolean {
      if (this.isSolanaNetwork) return false;
      return this.evmWalletsOrdered.length > 0;
    },
    requirementsAvailable(): boolean {
      return Boolean(this.selectedRequirements);
    },
    networkOptions(): Array<{ network: string; label: string }> {
      const supported = new Set(this.acceptsList.map((a) => String(a.network || '').toLowerCase()).filter(Boolean));
      if (supported.size === 0) {
        return [
          { network: 'base', label: 'Base' },
          { network: 'solana', label: 'Solana' }
        ];
      }

      const weight = (network: string) => {
        if (network === 'base' || network === 'eip155:8453') return 0;
        if (network.startsWith('solana')) return 1;
        return 2;
      };

      return Array.from(supported)
        .sort((a, b) => weight(a) - weight(b) || a.localeCompare(b))
        .map((network) => ({ network, label: this.formatNetworkLabel(network) }));
    },
    paymentSteps(): string[] {
      const network = this.expectedNetworkLabel || this.expectedNetwork || '';
      return [
        String(this.$t('order.message.x402Step1')),
        String(this.$t('order.message.x402Step2', { network })),
        String(this.$t('order.message.x402Step3')),
        String(this.$t('order.message.x402Step4'))
      ];
    },
    evmConnected(): boolean {
      return Boolean(this.selectedEvmWalletId && this.evmAddress);
    },
    evmProvider(): any | undefined {
      if (!this.selectedEvmWalletId) return undefined;
      return this.evmWallets.find((w) => w.id === this.selectedEvmWalletId)?.provider;
    },
    selectedEvmWalletName(): string | undefined {
      if (!this.selectedEvmWalletId) return undefined;
      return this.evmWallets.find((w) => w.id === this.selectedEvmWalletId)?.name;
    },
    selectedEvmWalletIcon(): string | undefined {
      if (!this.selectedEvmWalletId) return undefined;
      return this.evmWallets.find((w) => w.id === this.selectedEvmWalletId)?.icon;
    },
    evmWalletsOrdered(): IEvmWalletInfo[] {
      return [...this.evmWallets].sort((a, b) => a.name.localeCompare(b.name));
    },
    solanaConnected(): boolean {
      return Boolean((this as any).$wallet?.connected?.value);
    },
    solanaAddress(): string | undefined {
      const pk = (this as any).$wallet?.publicKey?.value;
      if (!pk || typeof pk.toBase58 !== 'function') return undefined;
      return pk.toBase58();
    },
    solanaWalletsOrdered(): any[] {
      const wallets = (this as any).$wallet?.wallets?.value ?? [];
      const weight = (readyState: string) => {
        if (readyState === 'Installed') return 0;
        if (readyState === 'Loadable') return 1;
        if (readyState === 'NotDetected') return 2;
        return 3;
      };
      return [...wallets].sort((a, b) => weight(a.readyState) - weight(b.readyState));
    },
    selectedSolanaWalletName(): string | undefined {
      return (this as any).$wallet?.wallet?.value?.adapter?.name;
    },
    selectedSolanaWalletIcon(): string | undefined {
      return (this as any).$wallet?.wallet?.value?.adapter?.icon;
    }
  },
  watch: {
    visible(value: boolean) {
      if (!value) {
        this.paymentError = undefined;
        this.solanaWalletModalVisible = false;
        this.evmWalletModalVisible = false;
        return;
      }
      if (!this.selectedNetwork) {
        const first = this.acceptsList[0]?.network;
        this.selectedNetwork = String(first || 'base').toLowerCase();
      }
      const supported = new Set(this.networkOptions.map((o) => o.network));
      const selected = String(this.selectedNetwork || '').toLowerCase();
      if (selected && !supported.has(selected)) {
        const fallback = this.networkOptions[0]?.network;
        if (fallback) this.selectedNetwork = fallback;
      }
      void this.maybeLoadRequirements();
    },
    selectedNetwork() {
      this.paymentError = undefined;
      if (!this.visible) return;
      void this.maybeLoadRequirements();
    }
  },
  mounted() {
    void this.refreshEvmWallets();
  },
  methods: {
    sleep(ms: number) {
      return new Promise<void>((resolve) => setTimeout(resolve, ms));
    },
    getErrorMessage(error: any): string {
      if (!error) return '';
      if (typeof error === 'string') return error;
      if (typeof error?.message === 'string') return error.message;
      try {
        return JSON.stringify(error);
      } catch {
        return String(error);
      }
    },
    isRetryableSolanaConnectError(error: any): boolean {
      const name = String(error?.name || '');
      if (name === 'WalletNotSelectedError') return true;
      const message = this.getErrorMessage(error).toLowerCase();
      return (
        message.includes('disconnected port object') ||
        message.includes('failed to send message to service worker') ||
        message.includes('message port closed') ||
        message.includes('extension context invalidated')
      );
    },
    async connectSolanaWalletWithRetry(adapterName?: string) {
      const walletApi: any = (this as any).$wallet;
      if (!walletApi) throw new Error('Wallet API not available');

      const maxAttempts = 2;
      let lastError: any;

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          if (adapterName) walletApi.select(adapterName);
          await nextTick();
          await walletApi.connect();
          return;
        } catch (error: any) {
          lastError = error;
          if (attempt < maxAttempts && this.isRetryableSolanaConnectError(error)) {
            const name = String(error?.name || '');
            const delayMs = name === 'WalletNotSelectedError' ? 0 : 300;
            if (delayMs) await this.sleep(delayMs);
            continue;
          }
          throw error;
        }
      }
      throw lastError;
    },
    formatNetworkLabel(network?: string): string {
      const configured = getEvmPaymentNetwork(network || '');
      if (configured) return configured.chainName;
      const lower = String(network || '').toLowerCase();
      if (lower === 'base' || lower === 'eip155:8453') return 'Base';
      if (lower === 'base-sepolia' || lower === 'eip155:84532') return 'Base Sepolia';
      if (lower === 'solana' || lower === 'solana:5eykt4usfv8p8njdtrepy1vzqkqzkvdp') return 'Solana';
      if (lower === 'solana-devnet') return 'Solana Devnet';
      if (lower === 'ethereum') return 'Ethereum';
      if (lower === 'sepolia') return 'Sepolia';
      if (lower === 'polygon') return 'Polygon';
      if (lower === 'arbitrum') return 'Arbitrum';
      if (lower === 'optimism') return 'Optimism';
      if (lower === 'bsc') return 'BNB Chain';
      if (lower === 'avalanche') return 'Avalanche';
      return network || 'Unknown';
    },
    async confirmPay(networkLabel?: string): Promise<boolean> {
      const network = networkLabel || this.expectedNetworkLabel || this.expectedNetwork || '';
      const title = String(this.$t?.('order.message.x402ConfirmTitle') || 'Confirm Payment');
      const message = String(
        this.$t?.('order.message.x402ConfirmDesc', { network }) || `Confirm USDC payment on ${network}?`
      );
      const confirmButtonText = String(this.$t?.('common.button.pay') || 'Pay');
      const cancelButtonText = String(this.$t?.('common.button.cancel') || 'Cancel');
      return ElMessageBox.confirm(message, title, {
        confirmButtonText,
        cancelButtonText,
        type: 'warning'
      })
        .then(() => true)
        .catch(() => false);
    },
    async onSelectSolanaWallet(wallet: any) {
      if (this.solanaWalletConnecting) return;
      if (!wallet?.adapter?.name) {
        return;
      }
      this.solanaWalletConnecting = true;
      try {
        await this.connectSolanaWalletWithRetry(wallet.adapter.name);
        this.solanaWalletModalVisible = false;
        trackWalletConnected('solana', 'order_checkout');
      } catch (error) {
        console.warn('wallet connect failed', error);
        ElMessage.error(String(this.$t?.('coin.message.connectError') || 'Wallet connect failed'));
      } finally {
        this.solanaWalletConnecting = false;
      }
    },
    async disconnectSolanaWallet() {
      try {
        await (this as any).$wallet.disconnect();
      } catch {}
    },
    openEvmWalletModal() {
      this.evmWalletModalVisible = true;
      void this.refreshEvmWallets();
    },
    async refreshEvmWallets() {
      this.evmWallets = (await discoverEvmWallets()).filter(
        (wallet): wallet is IEvmWalletInfo & { provider: NonNullable<IEvmWalletInfo['provider']> } =>
          wallet.readyState === 'Detected' && wallet.kind === 'injected' && Boolean(wallet.provider)
      );
    },
    async onSelectEvmWallet(wallet: IEvmWalletInfo) {
      if (!wallet.provider) return;
      this.evmWalletModalVisible = false;
      this.evmWalletConnecting = true;
      try {
        const accounts = (await wallet.provider.request({ method: 'eth_requestAccounts' })) as string[];
        const address = Array.isArray(accounts) ? accounts[0] : undefined;
        if (!address) {
          throw new Error('No account returned from wallet');
        }
        this.selectedEvmWalletId = wallet.id;
        this.evmAddress = address;
        await this.refreshChainId();
        await this.ensureNetwork();
        trackWalletConnected(this.evmRail, 'order_checkout');
      } catch (error) {
        console.warn('EVM wallet connect failed', error);
        ElMessage.error(String(this.$t?.('coin.message.connectError') || 'Wallet connect failed'));
        this.disconnectEvmWallet();
      } finally {
        this.evmWalletConnecting = false;
      }
    },
    disconnectEvmWallet() {
      this.selectedEvmWalletId = undefined;
      this.evmAddress = undefined;
      this.chainId = undefined;
    },
    async getFreshRequirements(): Promise<Record<string, any> | undefined> {
      // Prefer using the requirements already attached to the order/session
      // to avoid re-triggering the pay endpoint (which may legitimately
      // return HTTP 402 as part of the X402 protocol handshake).
      const existing = this.selectedRequirements;
      if (existing) return existing;
      try {
        const res = await orderOperator.pay(this.modelValue.id as any, { pay_way: 'X402' } as any);
        const data: any = res?.data;
        const accepts = Array.isArray(data?.accepts) ? filterX402Requirements(data.accepts) : undefined;
        const target = String(this.selectedNetworkResolved || '').toLowerCase();
        if (Array.isArray(accepts) && accepts.length) {
          const found = accepts.find((r: any) => String(r?.network || '').toLowerCase() === target);
          if (found) return found as Record<string, any>;
          if (!this.selectedNetwork) return accepts[0] as Record<string, any>;
          return undefined;
        }
        const raw = data?.payment_requirements;
        const pr = Array.isArray(raw) ? filterX402Requirements(raw) : raw;
        if (Array.isArray(pr) && pr.length) {
          const found = pr.find((r: any) => String(r?.network || '').toLowerCase() === target);
          if (found) return found as Record<string, any>;
          if (!this.selectedNetwork) return pr[0] as Record<string, any>;
          return undefined;
        }
        if (pr && typeof pr === 'object' && isX402NetworkEnabled(String(pr.network || '')))
          return pr as Record<string, any>;
        return undefined;
      } catch (err: any) {
        const data = err?.response?.data;
        if (data) {
          const accepts = Array.isArray(data?.accepts) ? filterX402Requirements(data.accepts) : undefined;
          const target = String(this.selectedNetworkResolved || '').toLowerCase();
          if (Array.isArray(accepts) && accepts.length) {
            const found = accepts.find((r: any) => String(r?.network || '').toLowerCase() === target);
            if (found) return found as Record<string, any>;
            if (!this.selectedNetwork) return accepts[0] as Record<string, any>;
            return undefined;
          }
          const raw = data?.payment_requirements;
          const pr = Array.isArray(raw) ? filterX402Requirements(raw) : raw;
          if (Array.isArray(pr) && pr.length) {
            const found = pr.find((r: any) => String(r?.network || '').toLowerCase() === target);
            if (found) return found as Record<string, any>;
            if (!this.selectedNetwork) return pr[0] as Record<string, any>;
            return undefined;
          }
          if (pr && typeof pr === 'object' && isX402NetworkEnabled(String(pr.network || '')))
            return pr as Record<string, any>;
        }
        return undefined;
      }
    },
    async maybeLoadRequirements(force = false) {
      const network = String(this.selectedNetworkResolved || '').toLowerCase();
      if (!network) return;
      if (this.runtimeRequirementsByNetwork[network]) return;
      const alreadyHas = this.acceptsList.some((r) => String(r.network || '').toLowerCase() === network);
      if (alreadyHas) return;
      if (!force && this.requirementsAttemptedByNetwork[network]) return;

      this.requirementsAttemptedByNetwork[network] = true;
      this.requirementsLoading = true;
      // The dialog can switch orders while this lookup is in flight.
      const orderId = this.modelValue?.id;
      try {
        const req = await this.getFreshRequirements();
        if (req) {
          this.fundingOrderByNetwork[network] = orderId;
          this.runtimeRequirementsByNetwork[network] = req;
        }
      } finally {
        this.requirementsLoading = false;
      }
    },
    async refreshChainId() {
      if (!this.evmProvider) return;
      try {
        const cid = await this.evmProvider.request({ method: 'eth_chainId' });
        if (typeof cid === 'string') this.chainId = cid;
      } catch {}
    },
    async ensureNetwork() {
      if (!this.evmProvider || !this.expectedChainIdHex) return;
      await this.refreshChainId();
      if (this.chainId && this.chainId.toLowerCase() === this.expectedChainIdHex.toLowerCase()) return;
      try {
        await this.evmProvider.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: this.expectedChainIdHex }]
        });
      } catch {
        try {
          await this.evmProvider.request({
            method: 'wallet_addEthereumChain',
            params: [this.getExpectedChainParams()]
          });
        } catch (err: any) {
          console.error('Failed to add Ethereum chain:', err);
          try {
            const fallback =
              (this.$t && (this.$t('order.message.x402NetworkSwitchFailed') as string)) ||
              'Your wallet does not support automatic network switching. Please switch to the required network in the wallet and try again.';
            ElMessage.warning(fallback);
          } catch {}
        }
      }
      await this.refreshChainId();
    },
    getExpectedChainParams() {
      const configured = getEvmPaymentNetwork(this.expectedNetwork || '');
      if (configured) return configured;
      const map: Record<string, any> = {
        base: {
          chainId: '0x2105',
          chainName: 'Base',
          nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
          rpcUrls: ['https://mainnet.base.org'],
          blockExplorerUrls: ['https://basescan.org']
        },
        'base-sepolia': {
          chainId: '0x14A34',
          chainName: 'Base Sepolia',
          nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
          rpcUrls: ['https://sepolia.base.org'],
          blockExplorerUrls: ['https://sepolia.basescan.org']
        }
      };
      const aliases: Record<string, string> = { 'eip155:8453': 'base', 'eip155:84532': 'base-sepolia' };
      const key = (this.expectedNetwork || '').toLowerCase();
      return map[aliases[key] || key] || { chainId: this.expectedChainIdHex };
    },
    async onPayWithSolanaWallet() {
      if (!this.modelValue?.id) return;
      const address = this.solanaAddress;
      if (!address) {
        ElMessage.error(String(this.$t?.('order.message.x402NeedConnectAccount') || 'Please connect a wallet first.'));
        return;
      }
      if (!this.requirementsAvailable) {
        ElMessage.error(String(this.$t?.('order.message.x402SolanaNotEnabled') || 'Solana payment is not available.'));
        return;
      }

      this.paymentError = undefined;
      this.signing = true;
      try {
        const ok = await this.confirmPay(this.expectedNetworkLabel);
        if (!ok) return;

        let requirements = await this.getFreshRequirements();
        if (!requirements) requirements = this.selectedRequirements;
        if (!requirements) {
          ElMessage.error(String(this.$t?.('order.message.x402PaymentFailed') || 'X402 payment failed.'));
          return;
        }

        // Multi-wallet support: Try different methods to sign and send transaction
        // Priority: 1. Phantom native, 2. Solflare native, 3. window.solana, 4. Wallet adapter sendTransaction
        // https://docs.phantom.com/solana/domain-and-transaction-warnings
        const walletApi: any = (this as any).$wallet;
        const adapter: any = walletApi?.wallet?.value?.adapter;

        const phantomProvider: any =
          typeof window !== 'undefined' ? (window as any).phantom?.solana || (window as any).solana : undefined;
        const solflareProvider: any = typeof window !== 'undefined' ? (window as any).solflare : undefined;

        let signAndSendFn: ((tx: any) => Promise<string | { signature: string }>) | undefined;

        if (phantomProvider?.isPhantom && typeof phantomProvider?.signAndSendTransaction === 'function') {
          signAndSendFn = phantomProvider.signAndSendTransaction.bind(phantomProvider);
        } else if (solflareProvider?.isSolflare && typeof solflareProvider?.signAndSendTransaction === 'function') {
          signAndSendFn = solflareProvider.signAndSendTransaction.bind(solflareProvider);
        } else if (
          typeof window !== 'undefined' &&
          (window as any).solana?.signAndSendTransaction &&
          !(window as any).solana?.isPhantom
        ) {
          signAndSendFn = (window as any).solana.signAndSendTransaction.bind((window as any).solana);
        } else if (walletApi?.sendTransaction && walletApi?.publicKey?.value) {
          const { Connection } = await import('@solana/web3.js');
          const extra = (requirements.extra || {}) as Record<string, any>;
          const network = String(requirements.network || 'solana').toLowerCase();
          const rpcUrl =
            extra.rpcUrl ||
            extra.rpc_url ||
            (network.includes('devnet') ? 'https://api.devnet.solana.com' : 'https://api.mainnet-beta.solana.com');
          const connection = new Connection(rpcUrl, 'confirmed');
          signAndSendFn = async (tx: any) => {
            const signature = await walletApi.sendTransaction(tx, connection);
            return { signature };
          };
        }

        let header: string;
        if (signAndSendFn) {
          const result = await executeSolanaPayment({
            requirements: requirements as SolanaPaymentRequirements,
            payerAddress: address,
            signAndSendTransaction: signAndSendFn,
            fetchBlockhash: (network) => this.fetchSolanaLatestBlockhash(network)
          });
          header = result.header;
        } else if (adapter?.signTransaction || adapter?.signAllTransactions) {
          header = await buildSolanaX402Header({
            requirements,
            payerAddress: address,
            signTransaction: adapter.signTransaction ? adapter.signTransaction.bind(adapter) : undefined,
            signAllTransactions: adapter.signAllTransactions ? adapter.signAllTransactions.bind(adapter) : undefined,
            fetchLatestBlockhash: (network) => this.fetchSolanaLatestBlockhash(network)
          });
        } else {
          throw new Error('Wallet does not support signing transactions');
        }
        this.paying = true;
        const { data } = await orderOperator.payX402WithHeader(this.modelValue.id, { pay_way: 'X402' } as any, header);
        this.$emit('update:modelValue', data as IOrder);
        this.$emit('hide');
      } catch (err: any) {
        this.paymentError = resolveX402PaymentError(err, this.$t.bind(this), 'order');
      } finally {
        this.signing = false;
        this.paying = false;
      }
    },
    async fetchSolanaLatestBlockhash(network: string): Promise<string> {
      const { data } = await httpClient.get('/x402/solana/latest-blockhash/', {
        params: { network: network || 'solana' }
      });
      const blockhash = (data as any)?.blockhash;
      if (!blockhash || typeof blockhash !== 'string') {
        throw new Error('Invalid blockhash response');
      }
      return blockhash;
    },
    async onPayWithWallet() {
      if (this.signing || this.paying) return;
      if (!this.modelValue?.id || !this.evmProvider || !this.evmAddress) {
        const fallback =
          (this.$t && (this.$t('order.message.x402PaymentFailed') as string)) ||
          'X402 wallet payment is not available right now. Please try again later.';
        ElMessage.error(fallback);
        return;
      }

      this.paymentError = undefined;
      this.signing = true;
      let stage: 'challenge' | 'sign' | 'submit' = 'challenge';
      try {
        // Always fetch fresh requirements from backend to avoid stale caps
        let requirements = await this.getFreshRequirements();

        if (!requirements) requirements = this.selectedRequirements;
        if (!requirements) {
          const fallback =
            (this.$t && (this.$t('order.message.x402PaymentFailed') as string)) ||
            'X402 wallet payment failed. Please try again later.';
          ElMessage.error(fallback);
          return;
        }

        await this.ensureNetwork();
        if (this.networkMismatch) {
          ElMessage.warning(
            String(
              this.$t?.('order.message.x402SwitchNetwork', {
                network: this.expectedNetworkLabel || this.expectedNetwork
              }) || 'Please switch your wallet network and try again.'
            )
          );
          return;
        }
        const network = String(requirements.network || this.expectedNetwork || '');
        trackX402OrderPaymentStage('challenge_received', this.evmRail, network);
        const ok = await this.confirmPay(this.expectedNetworkLabel);
        if (!ok) return;
        stage = 'sign';
        assertX402NetworkEnabled(String(requirements.network || ''));
        const header = await buildEVMPaymentSignatureHeader(
          requirements as PaymentRequirement,
          this.evmProvider,
          this.evmAddress
        );
        trackX402OrderPaymentStage('signature_created', this.evmRail, network);
        stage = 'submit';
        this.paying = true;
        trackX402OrderPaymentStage('signed_post_started', this.evmRail, network);
        const { data } = await orderOperator.payX402WithHeader(this.modelValue.id, { pay_way: 'X402' } as any, header);
        trackX402OrderPaymentStage('payment_succeeded', this.evmRail, network);
        this.$emit('update:modelValue', data as IOrder);
        this.$emit('hide');
      } catch (err: any) {
        const rejected = err?.code === 4001 || err?.code === '4001' || err?.name === 'X402PaymentCancelledError';
        trackX402OrderPaymentStage(
          rejected ? 'wallet_rejected' : 'payment_failed',
          this.evmRail,
          this.expectedNetwork,
          rejected
            ? 'user_rejected'
            : stage === 'sign'
              ? 'signing_error'
              : err?.response
                ? 'server_error'
                : 'network_or_cors'
        );
        this.paymentError = resolveX402PaymentError(err, this.$t.bind(this), 'order');
      } finally {
        this.signing = false;
        this.paying = false;
      }
    }
  }
});
</script>

<style lang="scss" scoped>
.x402-wallet-card-tag {
  margin-left: auto;
}

.x402-dialog {
  :deep(.el-dialog__body) {
    padding: 20px 22px 10px;
  }
  :deep(.el-dialog__footer) {
    padding: 16px 22px 20px;
  }
}

.x402-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.x402-intro {
  display: flex;
  align-items: center;
  gap: 12px;
}

.x402-intro-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  flex: none;
}

.x402-intro-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
}

.x402-wallet {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.x402-wallet-head {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  flex-wrap: wrap;
}

.x402-network {
  display: flex;
  align-items: center;
  gap: 10px;
}

.x402-network-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.x402-network-group :deep(.el-radio-button__inner) {
  border-color: var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  transition:
    background 0.15s ease,
    border-color 0.15s ease;
}

.x402-network-group :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  color: #fff;
}

.x402-alert {
  margin-top: 4px;
}

.x402-payment-error p {
  margin: 0 0 6px;
}

.x402-error-safety {
  color: var(--el-color-success);
  font-weight: 600;
}

.x402-error-code {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.x402-requirements-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: -4px;
}

.x402-wallet-card {
  width: 100%;
  max-width: 460px;
  margin: 6px auto 0;
  padding: 14px 16px;
  border-radius: 16px;
  background: var(--el-fill-color-lighter);
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.12);
}

.x402-wallet-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.x402-wallet-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.x402-funding {
  font-size: 13px;
  color: var(--el-text-color-regular);

  summary {
    cursor: pointer;
  }

  a {
    display: block;
    color: var(--el-color-primary);
    text-decoration: underline;
    padding-block: 4px;
  }
}

.x402-wallet-card-sub {
  margin-top: 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  word-break: break-all;
}

.x402-wallet-name {
  display: flex;
  align-items: center;
  gap: 8px;
}

.x402-wallet-card-actions {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
}

.x402-wallet-card-actions :deep(.el-button) {
  min-width: 170px;
}

.x402-wallet-card-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.x402-actions {
  margin-top: 10px;
  display: flex;
  justify-content: center;
}

.x402-steps {
  margin-top: 8px;
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--el-fill-color-lighter);
}

.x402-steps-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 10px;
}

.x402-steps-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.x402-step {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.x402-step-index {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
  flex: none;
  margin-top: 1px;
}

.x402-step-text {
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
}

.wallet-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 420px;
  overflow: auto;
}

.wallet-list-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-primary);
  cursor: pointer;
  box-shadow: var(--app-shadow-xs);
  transition:
    background 0.15s ease,
    box-shadow 0.15s ease;
}

.wallet-list-item:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.wallet-list-item:hover:not(:disabled) {
  background: var(--el-fill-color);
  border-color: var(--el-border-color);
}

.wallet-list-icon {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--el-bg-color);
  object-fit: contain;
  flex: none;
}

.wallet-list-name {
  flex: 1;
  text-align: left;
  font-size: 14px;
  color: var(--el-text-color-primary);
  min-width: 0;
}

.wallet-list-status {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-left: 8px;
  flex: none;
}

@media (max-width: 480px) {
  .x402-wallet-card-actions :deep(.el-button) {
    min-width: 100%;
  }
}
</style>
