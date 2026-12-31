<template>
  <div class="scheduled-tasks">
    <div class="inner" :class="{ 'inner-detail': isTaskDetail }">
      <template v-if="isTaskDetail">
        <div class="detail-navigation">
          <back-navigation @click="closeTaskLink">
            {{ $t('chat.scheduledTasks.title') }}
          </back-navigation>
        </div>
        <el-skeleton v-if="taskLoading" :rows="7" animated class="loading-block" />
        <el-empty v-else-if="taskLinkNotFound" :description="$t('chat.scheduledTasks.loadError')" class="empty">
          <el-button @click="closeTaskLink">{{ $t('chat.scheduledTasks.title') }}</el-button>
        </el-empty>
        <template v-else-if="selectedTask">
          <el-card class="detail-card" shadow="never">
            <div class="detail-header">
              <div class="task-heading">
                <h1 class="detail-title">{{ selectedTask.name }}</h1>
                <div class="task-id">
                  <span class="task-id-text">{{ $t('common.entity.id') }}: {{ selectedTask.id }}</span>
                  <copy-to-clipboard :content="selectedTask.id" class="inline-block shrink-0" />
                </div>
              </div>
              <div class="task-actions detail-actions">
                <el-switch
                  :model-value="selectedTask.state === 'enabled'"
                  :loading="togglingIds.includes(selectedTask.id)"
                  :disabled="togglingIds.includes(selectedTask.id)"
                  @change="(v: string | number | boolean) => toggleState(selectedTask!, v === true)"
                />
                <el-tooltip :content="$t('chat.scheduledTasks.triggerNow')" placement="top">
                  <el-button
                    text
                    class="icon-action"
                    :loading="triggeringId === selectedTask.id"
                    :aria-label="$t('chat.scheduledTasks.triggerNow')"
                    @click="triggerNow(selectedTask)"
                  >
                    <play-icon
                      v-if="triggeringId !== selectedTask.id"
                      :size="'1em' as any"
                      aria-hidden="true"
                      focusable="false"
                    />
                  </el-button>
                </el-tooltip>
                <el-tooltip :content="$t('common.button.edit')" placement="top">
                  <el-button
                    text
                    class="icon-action"
                    :aria-label="$t('common.button.edit')"
                    @click="openEdit(selectedTask)"
                  >
                    <edit-icon :size="16" aria-hidden="true" focusable="false" />
                  </el-button>
                </el-tooltip>
                <el-tooltip v-if="!managementOnly" :content="$t('chat.scheduledTasks.duplicate')" placement="top">
                  <el-button
                    text
                    class="icon-action"
                    :aria-label="$t('chat.scheduledTasks.duplicate')"
                    @click="openDuplicate(selectedTask)"
                  >
                    <copy-icon :size="16" aria-hidden="true" focusable="false" />
                  </el-button>
                </el-tooltip>
                <el-tooltip :content="$t('common.button.delete')" placement="top">
                  <el-button
                    text
                    type="danger"
                    class="icon-action"
                    :aria-label="$t('common.button.delete')"
                    @click="confirmDelete(selectedTask)"
                  >
                    <delete-icon :size="16" aria-hidden="true" focusable="false" />
                  </el-button>
                </el-tooltip>
              </div>
            </div>
            <div class="task-meta detail-meta">
              <meta-tag v-if="selectedTask.template_source" tone="brand" density="compact">{{
                selectedTask.template_source.snapshot.title
              }}</meta-tag>
              <status-badge :tone="stateTagType(selectedTask.state)" density="compact">{{
                $t(`chat.scheduledTasks.state.${selectedTask.state}`)
              }}</status-badge>
              <meta-tag v-if="selectedTask.state_reason === 'authorization_expired'" tone="warning" density="compact">
                {{ $t('chat.scheduledTasks.state.authorizationExpired') }}
              </meta-tag>
              <meta-tag class="meta-chip" density="compact">
                <time-icon class="meta-icon" :size="'1em' as any" aria-hidden="true" focusable="false" />
                {{ scheduleLabel(selectedTask.schedule) }}
              </meta-tag>
              <meta-tag v-if="selectedTask.execution !== 'local'" density="compact">
                {{ jitterLabel(selectedTask) }}
              </meta-tag>
              <meta-tag v-if="accountRunCount(selectedTask) > 1" tone="info" density="compact">
                {{ $t('chat.scheduledTasks.accountCount', { count: accountRunCount(selectedTask) }) }}
              </meta-tag>
              <meta-tag v-if="(selectedTask.trigger_probability ?? 1) < 1" density="compact">
                {{ $t('chat.scheduledTasks.probabilityBadge', { percent: probabilityPercent(selectedTask) }) }}
              </meta-tag>
              <meta-tag class="meta-chip" density="compact">
                <ai-icon class="meta-icon" :size="'1em' as any" aria-hidden="true" focusable="false" />
                {{ modelIdDisplayName(selectedTask.template.model) }}
              </meta-tag>
              <meta-tag v-if="selectedTask.execution === 'local'" class="meta-chip" density="compact">
                {{ selectedTask.device_name || $t('chat.scheduledTasks.execution.local') }}
              </meta-tag>
            </div>
            <p v-if="selectedTask.execution_expires_at" class="hint">
              {{
                $t('chat.scheduledTasks.grantExpiry', {
                  date: new Date(selectedTask.execution_expires_at * 1000).toLocaleString()
                })
              }}
            </p>
            <div v-if="showNextRun(selectedTask)" class="task-next-run" data-testid="next-run">
              {{ nextRunLabel(selectedTask) }}
            </div>
            <div class="detail-section-label">{{ $t('chat.scheduledTasks.form.prompt') }}</div>
            <div class="detail-prompt">{{ selectedTask.template.question }}</div>
          </el-card>

          <section class="detail-runs" :aria-label="$t('chat.scheduledTasks.viewRuns')">
            <div class="detail-runs-header">
              <h2 class="section-title">{{ $t('chat.scheduledTasks.viewRuns') }}</h2>
              <span class="detail-run-count">{{
                $t('chat.scheduledTasks.runCount', { count: selectedTask.run_count })
              }}</span>
            </div>
            <el-skeleton v-if="runsLoading" :rows="3" animated />
            <el-empty
              v-else-if="runsFailed && !runs.length"
              :description="$t('chat.scheduledTasks.loadError')"
              class="empty"
            >
              <el-button @click="loadTaskRuns(selectedTask.id)">{{ $t('common.button.refresh') }}</el-button>
            </el-empty>
            <el-empty v-else-if="!runs.length" :description="$t('chat.scheduledTasks.noRuns')" />
            <template v-else>
              <div class="run-list">
                <div
                  v-for="run in pagedRuns"
                  :key="run.id"
                  class="run-item"
                  :class="{ clickable: !!run.conversation_id }"
                  :tabindex="run.conversation_id ? 0 : -1"
                  :role="run.conversation_id ? 'button' : undefined"
                  @click="openRun(run)"
                  @keydown.enter="openRun(run)"
                  @keydown.space.prevent="openRun(run)"
                >
                  <div class="run-body">
                    <div class="run-line">
                      <span class="run-title">{{ run.conversation_title || formatTime(run.scheduled_at) }}</span>
                      <status-badge :tone="runTagType(run.status)" class="run-tag" density="compact">{{
                        $t(`chat.scheduledTasks.run.${run.status}`)
                      }}</status-badge>
                    </div>
                    <div v-if="run.conversation_preview" class="run-preview">{{ run.conversation_preview }}</div>
                    <div class="run-sub">
                      <meta-tag
                        v-for="(account, index) in run.run_accounts"
                        :key="`${account.connector_identifier}-${index}`"
                        tone="info"
                        class="run-account-tag"
                        density="compact"
                        >{{ accountTagText(account) }}</meta-tag
                      >
                      <span class="run-time">{{ formatTime(run.scheduled_at) }}</span>
                      <span v-if="runOutcomeText(run)" :class="run.status === 'failed' ? 'run-error' : 'run-outcome'">{{
                        runOutcomeText(run)
                      }}</span>
                    </div>
                  </div>
                  <div class="run-action">
                    <expand-right-icon
                      v-if="run.conversation_id"
                      class="run-arrow"
                      :size="'1em' as any"
                      aria-hidden="true"
                      focusable="false"
                    />
                    <span v-else class="run-noconv">{{ $t('chat.scheduledTasks.noConversation') }}</span>
                  </div>
                </div>
              </div>
              <div v-if="runs.length > runPageSize" class="pager run-pager">
                <pagination
                  :current-page="runPage"
                  :page-size="runPageSize"
                  :total="runs.length"
                  @change="onRunPageChange"
                />
              </div>
            </template>
          </section>
        </template>
      </template>

      <div v-if="!isTaskDetail" class="header">
        <h2 class="title">{{ $t('chat.scheduledTasks.title') }}</h2>
        <div v-if="activeTab === 'tasks'" class="header-actions">
          <el-input
            v-model="taskSearch"
            class="task-search"
            clearable
            :placeholder="$t('chat.scheduledTasks.searchPlaceholder')"
            :aria-label="$t('chat.scheduledTasks.searchPlaceholder')"
          >
            <template #prefix>
              <search-icon :size="16" aria-hidden="true" focusable="false" />
            </template>
          </el-input>
          <div class="task-view-control">
            <label for="scheduled-task-view">{{ $t('chat.scheduledTasks.view') }}</label>
            <el-select v-model="taskView" class="task-view-select" input-id="scheduled-task-view">
              <el-option :label="$t('chat.scheduledTasks.view.compact')" value="compact" />
              <el-option :label="$t('chat.scheduledTasks.view.rich')" value="rich" />
            </el-select>
          </div>
          <el-button v-if="deviceIdentity?.paired" @click="unbindDevice">{{
            $t('chat.scheduledTasks.unpair')
          }}</el-button>
          <el-dropdown
            v-if="!managementOnly"
            split-button
            type="primary"
            :disabled="saving"
            @click="openTemplateGallery"
            @command="onCreateCommand"
          >
            <add-icon :size="16" class="icon" aria-hidden="true" focusable="false" />
            {{ $t('chat.scheduledTasks.create') }}
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="template">{{
                  $t('chat.scheduledTemplates.createFromTemplate')
                }}</el-dropdown-item>
                <el-dropdown-item command="custom">{{ $t('chat.scheduledTemplates.createCustom') }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>

      <div v-if="!isTaskDetail" class="tabs" role="tablist" :aria-label="$t('chat.scheduledTasks.title')">
        <button
          v-for="tab in tabs"
          :key="tab"
          type="button"
          role="tab"
          class="tab"
          :class="{ active: activeTab === tab }"
          :aria-selected="activeTab === tab"
          @click="switchTab(tab)"
        >
          {{ $t(`chat.scheduledTasks.tab.${tab}`) }}
        </button>
      </div>

      <template v-if="!isTaskDetail && activeTab === 'tasks'">
        <p v-if="managementOnly" class="hint" role="status">{{ $t('chat.scheduledTasks.creationUnavailable') }}</p>
        <el-skeleton v-if="loading" :rows="4" animated class="loading-block" />

        <el-empty
          v-else-if="tasksFailed && !tasks.length"
          :description="$t('chat.scheduledTasks.loadError')"
          class="empty"
        >
          <el-button @click="loadTasks()">{{ $t('common.button.refresh') }}</el-button>
        </el-empty>
        <div v-else-if="!managementOnly && !tasks.length && !taskSearch.trim()" class="template-empty">
          <h3>{{ $t('chat.scheduledTemplates.emptyTitle') }}</h3>
          <p>{{ $t('chat.scheduledTemplates.emptyDescription') }}</p>
          <div class="template-empty-actions">
            <el-button type="primary" round @click="openTemplateGallery">
              {{ $t('chat.scheduledTemplates.browse') }}
            </el-button>
            <el-button round @click="openCreate">{{ $t('chat.scheduledTemplates.createCustom') }}</el-button>
          </div>
        </div>

        <el-empty
          v-else-if="!tasks.length"
          :description="$t(taskSearch.trim() ? 'chat.scheduledTasks.noSearchResults' : 'common.message.noData')"
          class="empty"
        />

        <template v-else-if="tasks.length">
          <div class="task-list card-gap">
            <el-card
              v-for="task in tasks"
              :key="task.id"
              class="task-card"
              :class="{ 'task-card-compact': taskView === 'compact' }"
              shadow="hover"
              @click="openTask(task)"
            >
              <div class="task-top">
                <div class="task-heading">
                  <div class="task-title-row">
                    <span
                      v-if="connectorIconsByTask[task.id]?.length"
                      class="task-connector-icons"
                      :title="connectorIconsByTask[task.id].map((icon) => icon.name).join(', ')"
                    >
                      <span
                        v-for="icon in connectorIconsByTask[task.id].slice(0, 3)"
                        :key="icon.identifier"
                        class="task-connector-icon"
                      >
                        <img
                          v-if="icon.icon_url && !brokenConnectorIcons[icon.icon_url]"
                          :src="icon.icon_url"
                          alt=""
                          loading="lazy"
                          @error="brokenConnectorIcons[icon.icon_url] = true"
                        />
                        <connection-icon v-else :size="13" aria-hidden="true" focusable="false" />
                      </span>
                      <span v-if="connectorIconsByTask[task.id].length > 3" class="task-connector-more"
                        >+{{ connectorIconsByTask[task.id].length - 3 }}</span
                      >
                    </span>
                    <div class="task-name" :title="task.name">{{ task.name }}</div>
                  </div>
                  <div v-if="taskView === 'rich'" class="task-id">
                    <span class="task-id-text">{{ $t('common.entity.id') }}: {{ task.id }}</span>
                    <copy-to-clipboard :content="task.id" class="inline-block shrink-0" />
                  </div>
                </div>
                <div class="task-actions" @click.stop>
                  <el-switch
                    :model-value="task.state === 'enabled'"
                    :loading="togglingIds.includes(task.id)"
                    :disabled="togglingIds.includes(task.id)"
                    @change="(v: string | number | boolean) => toggleState(task, v === true)"
                  />
                  <el-tooltip :content="$t('chat.scheduledTasks.triggerNow')" placement="top">
                    <el-button
                      text
                      class="icon-action"
                      :loading="triggeringId === task.id"
                      :aria-label="$t('chat.scheduledTasks.triggerNow')"
                      :title="$t('chat.scheduledTasks.triggerNow')"
                      @click="triggerNow(task)"
                    >
                      <play-icon
                        v-if="triggeringId !== task.id"
                        :size="'1em' as any"
                        aria-hidden="true"
                        focusable="false"
                      />
                    </el-button>
                  </el-tooltip>
                  <el-tooltip :content="$t('common.button.edit')" placement="top">
                    <el-button text class="icon-action" :aria-label="$t('common.button.edit')" @click="openEdit(task)">
                      <edit-icon :size="16" aria-hidden="true" focusable="false" />
                    </el-button>
                  </el-tooltip>
                  <el-tooltip v-if="!managementOnly" :content="$t('chat.scheduledTasks.duplicate')" placement="top">
                    <el-button
                      text
                      class="icon-action"
                      :aria-label="$t('chat.scheduledTasks.duplicate')"
                      @click="openDuplicate(task)"
                    >
                      <copy-icon :size="16" aria-hidden="true" focusable="false" />
                    </el-button>
                  </el-tooltip>
                  <el-tooltip :content="$t('common.button.delete')" placement="top">
                    <el-button
                      text
                      type="danger"
                      class="icon-action"
                      :aria-label="$t('common.button.delete')"
                      @click="confirmDelete(task)"
                    >
                      <delete-icon :size="16" aria-hidden="true" focusable="false" />
                    </el-button>
                  </el-tooltip>
                </div>
              </div>
              <div class="task-meta">
                <meta-tag v-if="taskView === 'rich' && task.template_source" tone="brand" density="compact">
                  {{ task.template_source.snapshot.title }}
                </meta-tag>
                <status-badge :tone="stateTagType(task.state)" density="compact">
                  {{ $t(`chat.scheduledTasks.state.${task.state}`) }}
                </status-badge>
                <meta-tag class="meta-chip" density="compact">
                  <time-icon class="meta-icon" :size="'1em' as any" aria-hidden="true" focusable="false" />
                  {{ scheduleLabel(task.schedule) }}
                </meta-tag>
                <meta-tag v-if="task.execution !== 'local'" density="compact">
                  {{ jitterLabel(task) }}
                </meta-tag>
                <meta-tag v-if="accountRunCount(task) > 1" tone="info" density="compact">
                  {{ $t('chat.scheduledTasks.accountCount', { count: accountRunCount(task) }) }}
                </meta-tag>
                <meta-tag v-if="(task.trigger_probability ?? 1) < 1" density="compact">
                  {{ $t('chat.scheduledTasks.probabilityBadge', { percent: probabilityPercent(task) }) }}
                </meta-tag>
                <meta-tag v-if="taskView === 'rich'" class="meta-chip" density="compact">
                  <ai-icon class="meta-icon" :size="'1em' as any" aria-hidden="true" focusable="false" />
                  {{ modelIdDisplayName(task.template.model) }}
                </meta-tag>
                <meta-tag v-if="task.execution === 'local'" class="meta-chip" density="compact">
                  {{ task.device_name || $t('chat.scheduledTasks.execution.local') }}
                </meta-tag>
                <span v-if="taskView === 'compact'" class="open-hint">
                  {{ $t('chat.scheduledTasks.viewRuns') }}
                  <expand-right-icon :size="'1em' as any" aria-hidden="true" focusable="false" />
                </span>
              </div>
              <div v-if="showNextRun(task)" class="task-next-run" data-testid="next-run">
                {{ nextRunLabel(task) }}
              </div>
              <div v-if="taskView === 'rich'" class="task-prompt">{{ task.template.question }}</div>
              <div v-if="taskView === 'rich' && task.last_output_snippet" class="task-last-output">
                {{ task.last_output_snippet }}
              </div>
              <div
                v-if="taskView === 'rich' || task.state_reason === 'authorization_expired' || task.last_error"
                class="task-footer"
              >
                <span v-if="taskView === 'rich'" class="run-count">
                  <refresh-icon :size="16" class="footer-icon" aria-hidden="true" focusable="false" />
                  {{ $t('chat.scheduledTasks.runCount', { count: task.run_count }) }}
                </span>
                <span v-if="task.state_reason === 'authorization_expired'" class="error-hint">{{
                  $t('chat.scheduledTasks.state.authorizationExpired')
                }}</span>
                <span v-else-if="task.last_error" class="error-hint">{{ errorCodeText(task.last_error) }}</span>
                <span v-if="taskView === 'rich'" class="open-hint">
                  {{ $t('chat.scheduledTasks.viewRuns') }}
                  <expand-right-icon :size="'1em' as any" aria-hidden="true" focusable="false" />
                </span>
              </div>
            </el-card>
          </div>

          <div v-if="taskCount > pageSize" class="pager">
            <pagination :current-page="page" :page-size="pageSize" :total="taskCount" @change="onPageChange" />
          </div>
        </template>
      </template>

      <template v-else-if="!isTaskDetail">
        <div class="filters" role="group" :aria-label="$t('chat.scheduledTasks.tab.runs')">
          <filter-chip
            v-for="opt in statusFilters"
            :key="opt"
            :selected="allRunsStatus === opt"
            @click="onStatusFilter(opt)"
          >
            {{ opt === 'all' ? $t('chat.scheduledTasks.filterAll') : $t(`chat.scheduledTasks.run.${opt}`) }}
          </filter-chip>
        </div>

        <el-skeleton v-if="allRunsLoading" :rows="4" animated class="loading-block" />

        <el-empty
          v-else-if="allRunsFailed && !allRuns.length"
          :description="$t('chat.scheduledTasks.loadError')"
          class="empty"
        >
          <el-button @click="loadAllRuns()">{{ $t('common.button.refresh') }}</el-button>
        </el-empty>
        <el-empty v-else-if="!allRuns.length" :description="$t('chat.scheduledTasks.noRuns')" class="empty" />

        <template v-else>
          <div class="run-list">
            <div
              v-for="run in allRuns"
              :key="run.id"
              class="run-item"
              :class="{ clickable: !!run.conversation_id }"
              :tabindex="run.conversation_id ? 0 : -1"
              :role="run.conversation_id ? 'button' : undefined"
              @click="openRun(run)"
              @keydown.enter="openRun(run)"
              @keydown.space.prevent="openRun(run)"
            >
              <div class="run-body">
                <div class="run-line">
                  <span class="run-title">{{ run.conversation_title || formatTime(run.scheduled_at) }}</span>
                  <status-badge :tone="runTagType(run.status)" class="run-tag" density="compact">
                    {{ $t(`chat.scheduledTasks.run.${run.status}`) }}
                  </status-badge>
                </div>
                <div v-if="run.conversation_preview" class="run-preview">{{ run.conversation_preview }}</div>
                <div class="run-sub">
                  <meta-tag v-if="run.task_name" tone="info" class="run-task-tag" density="compact">
                    {{ run.task_name }}
                  </meta-tag>
                  <meta-tag v-if="run.execution === 'local'" tone="info" class="run-task-tag" density="compact">
                    {{ run.device_name || $t('chat.scheduledTasks.execution.local') }}
                  </meta-tag>
                  <meta-tag
                    v-for="(account, index) in run.run_accounts"
                    :key="`${account.connector_identifier}-${index}`"
                    tone="info"
                    class="run-account-tag"
                    density="compact"
                  >
                    {{ accountTagText(account) }}
                  </meta-tag>
                  <span class="run-time">{{ formatTime(run.scheduled_at) }}</span>
                  <span
                    v-if="runOutcomeText(run)"
                    :class="run.status === 'failed' ? 'run-error' : 'run-outcome'"
                    :title="runOutcomeText(run)"
                  >
                    {{ runOutcomeText(run) }}
                  </span>
                </div>
              </div>
              <div class="run-action">
                <expand-right-icon
                  v-if="run.conversation_id"
                  class="run-arrow"
                  :size="'1em' as any"
                  aria-hidden="true"
                  focusable="false"
                />
                <span v-else class="run-noconv">{{ $t('chat.scheduledTasks.noConversation') }}</span>
              </div>
            </div>
          </div>

          <div v-if="allRunsCount > allRunsPageSize" class="pager">
            <pagination
              :current-page="allRunsPage"
              :page-size="allRunsPageSize"
              :total="allRunsCount"
              @change="onAllRunsPageChange"
            />
          </div>
        </template>
      </template>
    </div>

    <scheduled-template-wizard
      v-if="token && !managementOnly"
      v-model="showTemplateWizard"
      :token="token"
      :initial-category="templateInitialCategory"
      @created="onTemplateCreated"
    />

    <!-- Create / edit dialog -->
    <el-dialog
      v-model="showCreateDialog"
      :title="editingTask ? $t('chat.scheduledTasks.edit') : $t('chat.scheduledTasks.create')"
      width="540px"
      :close-on-click-modal="false"
      :close-on-press-escape="!saving"
      :show-close="!saving"
      class="scheduled-task-dialog"
    >
      <el-form :model="form" label-width="92px">
        <el-form-item :label="$t('chat.scheduledTasks.form.name')">
          <el-input v-model="form.name" :placeholder="$t('chat.scheduledTasks.form.namePlaceholder')" maxlength="80" />
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.prompt')" required>
          <el-input
            v-model="form.question"
            type="textarea"
            :rows="6"
            :placeholder="$t('chat.scheduledTasks.form.promptPlaceholder')"
          />
          <div class="hint">{{ $t('chat.scheduledTasks.form.promptHint') }}</div>
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.model')">
          <el-select v-model="form.model" style="width: 100%" filterable>
            <el-option-group v-for="g in modelGroups" :key="g.name" :label="g.getDisplayName()">
              <el-option v-for="m in g.models" :key="m.name" :label="modelDisplayName(m)" :value="m.name" />
            </el-option-group>
          </el-select>
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.execution')">
          <el-radio-group v-model="form.execution">
            <el-radio value="cloud">{{ $t('chat.scheduledTasks.execution.cloud') }}</el-radio>
            <el-tooltip :content="localUnavailableReason" :disabled="canRunLocally" placement="top">
              <span class="inline-block">
                <el-radio value="local" :disabled="!canRunLocally">
                  {{
                    deviceIdentity
                      ? $t('chat.scheduledTasks.execution.localNamed', { device: deviceIdentity.device_name })
                      : $t('chat.scheduledTasks.execution.local')
                  }}
                </el-radio>
              </span>
            </el-tooltip>
          </el-radio-group>
          <div class="hint">
            {{
              form.execution === 'local'
                ? $t('chat.scheduledTasks.form.executionLocalHint')
                : $t('chat.scheduledTasks.form.executionCloudHint')
            }}
          </div>
        </el-form-item>

        <el-form-item v-if="form.execution === 'local'" :label="$t('chat.scheduledTasks.form.localTools')">
          <el-select
            v-model="form.authorizedLocalTools"
            multiple
            filterable
            style="width: 100%"
            :placeholder="$t('chat.scheduledTasks.form.localToolsPlaceholder')"
          >
            <el-option v-for="spec in localToolSpecs" :key="spec.name" :label="spec.name" :value="spec.name">
              <span>{{ spec.name }}</span>
            </el-option>
          </el-select>
          <div class="hint">{{ $t('chat.scheduledTasks.form.localToolsHint') }}</div>
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.schedule')">
          <el-radio-group v-model="form.scheduleType">
            <el-radio value="interval">{{ $t('chat.scheduledTasks.scheduleType.interval') }}</el-radio>
            <el-radio value="hourly">{{ $t('chat.scheduledTasks.scheduleType.hourly') }}</el-radio>
            <el-radio value="daily">{{ $t('chat.scheduledTasks.scheduleType.daily') }}</el-radio>
            <el-radio value="weekly">{{ $t('chat.scheduledTasks.scheduleType.weekly') }}</el-radio>
            <el-radio value="cron">{{ $t('chat.scheduledTasks.scheduleType.cron') }}</el-radio>
          </el-radio-group>
          <div v-if="schedulePreview" class="schedule-preview">
            <time-icon class="preview-icon" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('chat.scheduledTasks.form.schedulePreview', { text: schedulePreview }) }}
          </div>
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.timezone')" required>
          <el-select v-model="form.timezone" filterable style="width: 100%">
            <el-option v-for="tz in timezoneOptions" :key="tz" :label="timeZoneLabel(tz)" :value="tz" />
          </el-select>
          <div class="hint">
            {{ $t('chat.scheduledTasks.form.timezoneHint', { timezone: detectedTimezoneLabel }) }}
          </div>
        </el-form-item>

        <el-form-item v-if="form.scheduleType === 'interval'" :label="$t('chat.scheduledTasks.scheduleType.interval')">
          <el-input-number
            v-model="form.intervalValue"
            :min="1"
            :max="intervalMax"
            :step="1"
            controls-position="right"
          />
          <el-select v-model="form.intervalUnit" style="width: 110px; margin-left: 8px">
            <el-option :label="$t('chat.scheduledTasks.form.intervalUnit.minute')" value="minute" />
            <el-option :label="$t('chat.scheduledTasks.form.intervalUnit.hour')" value="hour" />
            <el-option :label="$t('chat.scheduledTasks.form.intervalUnit.day')" value="day" />
          </el-select>
          <div class="hint">{{ $t('chat.scheduledTasks.form.intervalHint') }}</div>
        </el-form-item>

        <el-form-item v-if="form.scheduleType === 'hourly'" :label="$t('chat.scheduledTasks.form.hourlyMinute')">
          <el-input-number v-model="form.hourlyMinute" :min="0" :max="59" :step="1" controls-position="right" />
          <div class="hint">{{ $t('chat.scheduledTasks.form.hourlyMinuteHint') }}</div>
        </el-form-item>

        <el-form-item v-if="form.scheduleType === 'daily'" :label="$t('chat.scheduledTasks.form.time')">
          <el-time-picker v-model="form.dailyTime" format="HH:mm" value-format="HH:mm" />
        </el-form-item>

        <el-form-item v-if="form.scheduleType === 'weekly'" :label="$t('chat.scheduledTasks.form.weekday')">
          <el-select v-model="form.weekday" style="width: 120px">
            <el-option v-for="(d, i) in weekdays" :key="i" :label="d" :value="i" />
          </el-select>
          <el-time-picker v-model="form.dailyTime" format="HH:mm" value-format="HH:mm" style="margin-left: 8px" />
        </el-form-item>

        <el-form-item v-if="form.scheduleType === 'cron'" :label="$t('chat.scheduledTasks.form.cron')">
          <el-input v-model="form.cronExpr" placeholder="0 9 * * *" />
          <div class="hint">{{ $t('chat.scheduledTasks.form.cronHint') }}</div>
        </el-form-item>

        <el-form-item v-if="form.execution === 'cloud'" :label="$t('chat.scheduledTasks.form.jitterSeconds')">
          <el-input-number
            v-model="form.jitterSeconds"
            :min="0"
            :precision="0"
            :step="60"
            controls-position="right"
            :aria-label="$t('chat.scheduledTasks.form.jitterSeconds')"
          />
          <div class="hint">{{ $t('chat.scheduledTasks.form.jitterHelp') }}</div>
          <div v-if="effectiveJitter(buildSchedule(), form.jitterSeconds) < form.jitterSeconds" class="hint">
            {{
              $t('chat.scheduledTasks.form.jitterLimit', {
                seconds: effectiveJitter(buildSchedule(), form.jitterSeconds)
              })
            }}
          </div>
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.triggerProbability')">
          <el-input-number
            v-model="form.triggerProbability"
            :min="0"
            :max="1"
            :step="0.1"
            controls-position="right"
            :aria-label="$t('chat.scheduledTasks.form.triggerProbability')"
          />
          <div class="hint">{{ $t('chat.scheduledTasks.form.triggerProbabilityHelp') }}</div>
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.skills')">
          <el-select
            v-model="form.authorizedSkills"
            style="width: 100%"
            multiple
            filterable
            collapse-tags
            collapse-tags-tooltip
            :loading="skillsLoading"
            :placeholder="$t('chat.scheduledTasks.form.skillsPlaceholder')"
            @visible-change="onSkillSelectVisible"
          >
            <el-option
              v-for="skill in authorizableSkills"
              :key="skill.slug"
              :label="skillLabel(skill)"
              :value="skill.slug"
              :disabled="!skill.connected"
            >
              <div class="skill-option">
                <span class="skill-option-name">{{ skillLabel(skill) }}</span>
                <span v-if="!skill.connected" class="skill-option-missing">
                  {{ $t('chat.scheduledTasks.form.skillMissing') }}
                </span>
              </div>
            </el-option>
          </el-select>
          <div class="hint">{{ $t('chat.scheduledTasks.form.skillsHint') }}</div>
        </el-form-item>

        <el-form-item
          v-if="selectedBrowserSkills.length"
          :label="$t('chat.scheduledTasks.form.browserConnection')"
          required
        >
          <el-select v-model="form.browserConnectionId" style="width: 100%">
            <el-option
              v-for="connection in selectedBrowserConnections"
              :key="connection.connection_id"
              :label="`${connection.name} · ${connection.device_name}`"
              :value="connection.connection_id"
              :disabled="!connection.online || !connection.compatible"
            />
          </el-select>
          <div v-if="selectedBrowserConnection" class="browser-binding-summary">
            <div>{{ selectedBrowserConnection.allowed_origins.join(', ') }}</div>
            <div>
              {{
                $t('chat.scheduledTasks.form.browserEffects', {
                  effects: selectedBrowserConnection.side_effects.join(', ')
                })
              }}
            </div>
            <div>
              {{
                $t('chat.scheduledTasks.form.authorizationExpires', { time: formatTime(form.authorizationExpiresAt) })
              }}
            </div>
          </div>
        </el-form-item>

        <!-- Only rendered for connectors the user holds several accounts of;
             everything else silently uses that connector's default account. -->
        <el-form-item
          v-for="choice in accountChoices"
          :key="choice.identifier"
          :label="$t('chat.scheduledTasks.form.connectionAccount', { connector: choice.label })"
        >
          <el-select
            v-model="form.connectionAccounts[choice.identifier]"
            multiple
            filterable
            collapse-tags
            collapse-tags-tooltip
            :multiple-limit="accountSelectionLimit(choice.identifier)"
            clearable
            :placeholder="$t('chat.scheduledTasks.form.connectionAccountDefault')"
            style="width: 100%"
          >
            <el-option
              v-for="account in choice.accounts"
              :key="account.connection_id"
              :label="
                account.is_default
                  ? `${account.label || account.account_name} · ${$t('chat.scheduledTasks.form.accountIsDefault')}`
                  : account.label || account.account_name
              "
              :value="account.connection_id"
            />
          </el-select>
          <div v-if="form.execution === 'cloud'" class="hint">
            {{ $t('chat.scheduledTasks.form.multipleAccountsHelp') }}
          </div>
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.mcpServers')">
          <el-select
            v-model="form.authorizedMcpServers"
            style="width: 100%"
            multiple
            filterable
            collapse-tags
            collapse-tags-tooltip
            :loading="skillsLoading"
            :placeholder="$t('chat.scheduledTasks.form.mcpServersPlaceholder')"
            @visible-change="onSkillSelectVisible"
          >
            <el-option
              v-for="server in authorizableMcpServers"
              :key="server.slug"
              :label="mcpServerLabel(server)"
              :value="server.slug"
            />
          </el-select>
          <div class="hint">{{ $t('chat.scheduledTasks.form.mcpServersHint') }}</div>
        </el-form-item>

        <el-form-item :label="$t('chat.scheduledTasks.form.maxTurns')">
          <el-input-number v-model="form.maxTurns" :min="1" :max="500" :step="1" controls-position="right" />
          <div class="hint">{{ $t('chat.scheduledTasks.form.maxTurnsHint') }}</div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button :disabled="saving" @click="closeTaskDialog">{{ $t('common.button.cancel') }}</el-button>
        <el-button type="primary" :loading="saving" @click="saveTask">
          {{ $t('common.button.confirm') }}
        </el-button>
      </template>
    </el-dialog>
    <el-dialog
      v-model="showTriggerDialog"
      class="scheduled-trigger-dialog"
      :title="$t('chat.scheduledTasks.triggerAccountsTitle')"
      width="min(480px, 92vw)"
      @close="resetTriggerSelection"
    >
      <template v-if="triggerSelectionTask">
        <p>{{ triggerSelectionTask.name }}</p>
        <p class="hint">
          {{ $t('chat.scheduledTasks.triggerAccountsHint') }}
        </p>
        <el-checkbox
          :model-value="triggerConnectionIds.length === triggerAccountChoices.length"
          :indeterminate="triggerConnectionIds.length > 0 && triggerConnectionIds.length < triggerAccountChoices.length"
          @change="triggerConnectionIds = $event ? triggerAccountChoices.map((account) => account.connection_id) : []"
        >
          {{ $t('chat.scheduledTasks.triggerAccountsSelectAll') }}
        </el-checkbox>
        <el-checkbox-group
          v-model="triggerConnectionIds"
          class="trigger-account-list"
          :aria-label="$t('chat.scheduledTasks.triggerAccountsTitle')"
        >
          <el-checkbox
            v-for="account in triggerAccountChoices"
            :key="account.connection_id"
            :value="account.connection_id"
          >
            {{ account.label }}
          </el-checkbox>
        </el-checkbox-group>
      </template>
      <template #footer>
        <el-button @click="showTriggerDialog = false">{{ $t('common.button.cancel') }}</el-button>
        <el-button type="primary" :disabled="!triggerConnectionIds.length" @click="confirmTriggerAccounts">
          {{ $t('chat.scheduledTasks.triggerAccountsConfirm', { count: triggerConnectionIds.length }) }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="ts">
import { BackNavigation, FilterChip, MetaTag, StatusBadge } from '@acedatacloud/core/components';
import { AiIcon, ConnectionIcon, ExpandRightIcon, PlayIcon, TimeIcon } from '@acedatacloud/core/icons/components';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import { defineComponent } from 'vue';
import {
  ElButton,
  ElCard,
  ElCheckbox,
  ElCheckboxGroup,
  ElSkeleton,
  ElEmpty,
  ElSwitch,
  ElTooltip,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElSelect,
  ElOption,
  ElOptionGroup,
  ElRadioGroup,
  ElRadio,
  ElTimePicker,
  ElInputNumber,
  ElMessage,
  ElMessageBox,
  ElDropdown,
  ElDropdownMenu,
  ElDropdownItem
} from 'element-plus';
import { Pagination } from '@acedatacloud/core/components';
import { AddIcon } from '@acedatacloud/core/icons/add';
import { CopyIcon } from '@acedatacloud/core/icons/copy';
import { DeleteIcon } from '@acedatacloud/core/icons/delete';
import { EditIcon } from '@acedatacloud/core/icons/edit';
import { RefreshIcon } from '@acedatacloud/core/icons/refresh';
import { SearchIcon } from '@acedatacloud/core/icons/search';
import { connectionOperator, type IConnectorCatalogItem } from '@/operators/connection';
import {
  scheduledTasksOperator,
  IScheduledTask,
  IScheduledConnectionBinding,
  IScheduledRun,
  IScheduledRunStatus,
  IScheduleSpec,
  IAuthorizableSkill,
  IAuthorizableMcpServer,
  IScheduledTaskTemplateDefinition,
  ScheduledTaskPayload,
  IScheduledTaskCapabilityDetail,
  extractSkillNotActive,
  isRunWorthPolling
} from '@/operators/scheduledTasks';
import type {
  IAuthorizableBrowserConnection,
  IAuthorizableConnectionAccount,
  IRunConnectionAccount,
  IScheduledBrowserBinding,
  IScheduledExecution
} from '@/operators/scheduledTasks';
import { findSavedChatModel, CHAT_MODEL_GROUPS, CHAT_MODEL_NAME_GPT_5_6_SOL } from '@/constants';
import { isApiToken, scheduledConsent, scheduledEnabled } from '@/utils/tokenExchange';
import { credentialSelection } from '@/utils/credentialSelection';
import { getSurface, isDesktop } from '@/utils/surface';
import { desktopBridge, localExec, type LocalToolSpec } from '@/utils/desktop';
import type { IChatModel, IChatModelGroup, ISite } from '@/models';
import { resolveModelDisplayName, selectableChatModels } from '@/utils/modelPresentation';
import { ROUTE_CHAT_SCHEDULED_TASKS, ROUTE_CHAT_SCHEDULED_TASK_DETAIL } from '@/router/constants';
import { detectedTimeZone, isValidTimeZone, listTimeZones, timeZoneLabel } from '@/utils/timezones';
import ScheduledTemplateWizard from '@/components/scheduledTemplates/ScheduledTemplateWizard.vue';
import { taskConnectorIcons, type ITaskConnectorIcon } from './scheduledTaskConnectors';

const USER_TZ = detectedTimeZone();

type ScheduledTab = 'tasks' | 'runs';
type RunStatusFilter = 'all' | IScheduledRunStatus;
type TaskView = 'compact' | 'rich';

// Default agent turn budget for a scheduled task run. Mirrors the worker's
// DEFAULT_MAX_TURNS; the worker clamps to [1, 500].
const DEFAULT_SCHEDULED_MAX_TURNS = 500;

// Poll pending rows for status and transcript updates. Older runs may also gain
// their conversation link only after the agent loop returns.
const RUN_POLL_INTERVAL_MS = 12 * 1000;
// Stop after this many consecutive failures. A poll is silent by design, so
// without a circuit breaker an expired token would retry unseen every 12s for
// as long as the pending rows stay within the give-up window.
const RUN_POLL_MAX_FAILURES = 3;

interface TaskForm {
  name: string;
  question: string;
  model: string;
  scheduleType: 'interval' | 'hourly' | 'daily' | 'weekly' | 'cron';
  intervalValue: number;
  intervalUnit: 'minute' | 'hour' | 'day';
  hourlyMinute: number;
  dailyTime: string;
  weekday: number;
  cronExpr: string;
  timezone: string;
  jitterSeconds: number;
  triggerProbability: number;
  authorizedSkills: string[];
  authorizedMcpServers: string[];
  browserConnectionId: string;
  /** Selected accounts per connector; empty means its default account. */
  connectionAccounts: Record<string, string[]>;
  authorizationExpiresAt: number;
  maxTurns: number;
  /** Where the task runs. `local` is only offered on desktop — see
   *  `canRunLocally`. */
  execution: IScheduledExecution;
  /** Local tool names this task may use when running unattended. Nobody is at
   *  the machine to answer a consent prompt, so authorization is granted here,
   *  up front, or not at all. */
  authorizedLocalTools: string[];
}

export default defineComponent({
  name: 'ScheduledTasks',
  components: {
    FilterChip,
    MetaTag,
    StatusBadge,
    AiIcon,
    ConnectionIcon,
    BackNavigation,
    ExpandRightIcon,
    PlayIcon,
    TimeIcon,
    AddIcon,
    CopyIcon,
    DeleteIcon,
    EditIcon,
    RefreshIcon,
    SearchIcon,
    ElButton,
    ElCard,
    ElCheckbox,
    ElCheckboxGroup,
    ElSkeleton,
    ElEmpty,
    ElSwitch,
    ElTooltip,
    ElDialog,
    ElForm,
    ElFormItem,
    ElInput,
    ElSelect,
    ElOption,
    ElOptionGroup,
    ElRadioGroup,
    ElRadio,
    ElTimePicker,
    ElInputNumber,
    ElDropdown,
    ElDropdownMenu,
    ElDropdownItem,
    Pagination,
    CopyToClipboard,
    ScheduledTemplateWizard
  },
  data() {
    return {
      tasks: [] as IScheduledTask[],
      taskCount: 0,
      taskSearch: '',
      taskSearchTimer: null as ReturnType<typeof setTimeout> | null,
      tasksRequestId: 0,
      tasksFailed: false,
      allRunsFailed: false,
      runsFailed: false,
      taskView: 'compact' as TaskView,
      connectorCatalog: [] as IConnectorCatalogItem[],
      connectorSkills: [] as IAuthorizableSkill[],
      connectorMcpServers: [] as IAuthorizableMcpServer[],
      connectorTemplates: [] as IScheduledTaskTemplateDefinition[],
      brokenConnectorIcons: {} as Record<string, boolean>,
      connectorIconLoadId: 0,
      runs: [] as IScheduledRun[],
      activeTab: 'tasks' as ScheduledTab,
      tabs: ['tasks', 'runs'] as ScheduledTab[],
      statusFilters: ['all', 'success', 'failed', 'indeterminate', 'skipped', 'running', 'queued'] as RunStatusFilter[],
      allRuns: [] as IScheduledRun[],
      allRunsCount: 0,
      allRunsLoading: false,
      allRunsStatus: 'all' as RunStatusFilter,
      allRunsPage: 1,
      allRunsPageSize: 20,
      // Bumped on every all-runs request so a slow response from a stale
      // filter/page can't overwrite the newest one.
      allRunsRequestId: 0,
      loading: false,
      runsLoading: false,
      skillsLoading: false,
      skillsInflight: null as Promise<boolean> | null,
      saving: false,
      showCreateDialog: false,
      showTemplateWizard: false,
      templateInitialCategory: '',
      taskLinkNotFound: false,
      taskLoading: false,
      selectedTask: null as IScheduledTask | null,
      editingTask: null as IScheduledTask | null,
      authorizableSkills: [] as IAuthorizableSkill[],
      authorizableMcpServers: [] as IAuthorizableMcpServer[],
      togglingIds: [] as string[],
      triggeringId: '' as string,
      showTriggerDialog: false,
      triggerSelectionTask: null as IScheduledTask | null,
      triggerConnectionIds: [] as string[],
      weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      page: 1,
      pageSize: 10,
      runPage: 1,
      runPageSize: 8,
      // One timer serves both run lists; whichever is on screen refreshes.
      runPollTimer: null as ReturnType<typeof setInterval> | null,
      runPollInFlight: false,
      // Identifies the current poll so an abandoned one can't release the
      // in-flight guard belonging to its successor.
      runPollSeq: 0,
      // Consecutive failed refreshes. An expired token fails every poll while
      // leaving the pending rows on screen, which would otherwise keep the
      // timer armed forever on an error nobody is being told about.
      runPollFailures: 0,
      // Bumped per detail request so a stale response can't clear the skeleton
      // or overwrite rows belonging to a task the user has since moved on from.
      runsRequestId: 0,
      form: this.emptyForm() as TaskForm,
      // Desktop identity + local tool inventory, loaded once when the dialog
      // opens on desktop. Both stay null elsewhere, which is what disables the
      // "this device" option.
      deviceIdentity: null as null | {
        device_id: string;
        device_name: string;
        open_at_login: boolean;
        secure?: boolean;
        paired?: boolean;
      },
      localToolSpecs: [] as LocalToolSpec[]
    };
  },
  computed: {
    connectorIconsByTask(): Record<string, ITaskConnectorIcon[]> {
      return Object.fromEntries(
        this.tasks.map((task) => [
          task.id,
          taskConnectorIcons(
            task,
            this.connectorSkills,
            this.connectorMcpServers,
            this.connectorTemplates,
            this.connectorCatalog
          )
        ])
      );
    },
    /**
     * Can this client run a task on the machine it is on?
     *
     * Desktop only, for now. iOS cannot: it has no background execution mode,
     * so a task could only run while the user was already looking at the app.
     * Android could in principle but needs a scheduler we have not built. Both
     * are offered the cloud, which is what they use today.
     */
    canRunLocally(): boolean {
      return (
        isDesktop() &&
        !!this.deviceIdentity &&
        (!isApiToken(this.token) ||
          (scheduledEnabled(true) && !!this.deviceIdentity.secure && !!desktopBridge()?.scheduler?.bindDevice))
      );
    },
    /** Why the local option is unavailable, if it is. Shown as a tooltip so the
     *  disabled radio explains itself instead of just being dead. */
    localUnavailableReason(): string {
      if (this.canRunLocally) return '';
      const surface = getSurface();
      if (surface === 'ios' || surface === 'android') {
        return this.$t('chat.scheduledTasks.form.executionMobileUnsupported') as string;
      }
      if (surface === 'web') return this.$t('chat.scheduledTasks.form.executionWebUnsupported') as string;
      return this.$t('chat.scheduledTasks.form.executionDeviceUnavailable') as string;
    },
    managementOnly(): boolean {
      return isApiToken(this.token) && !scheduledEnabled();
    },
    selection(): string | undefined {
      return credentialSelection(this.$store.state.chat?.credential);
    },
    token(): string | undefined {
      return this.$store.state.chat?.credential?.token;
    },
    // Models from site-enabled chat services, grouped by provider (mirrors nav gating).
    modelGroups(): IChatModelGroup[] {
      const site = (this.$store.getters?.site ?? this.$store.state.site) as ISite | undefined;
      const features = site?.features ?? {};
      return CHAT_MODEL_GROUPS.filter((g) => features[g.name]?.enabled !== false)
        .map((g) => {
          const models = selectableChatModels(site, g);
          // Keep the saved model visible when editing a task that predates this Site setting.
          const saved = findSavedChatModel(this.editingTask?.template.model);
          if (saved?.modelGroup === g.name && !models.some((model) => model.name === saved.name)) models.push(saved);
          return { ...g, models };
        })
        .filter((g) => g.models.length > 0);
    },
    isTaskDetail(): boolean {
      return !!this.$route?.params?.id;
    },
    pagedRuns(): IScheduledRun[] {
      const start = (this.runPage - 1) * this.runPageSize;
      return this.runs.slice(start, start + this.runPageSize);
    },
    // Sensible upper bound for the interval number input, per selected unit.
    intervalMax(): number {
      return this.form.intervalUnit === 'minute' ? 1440 : this.form.intervalUnit === 'hour' ? 720 : 365;
    },
    // Live human-readable summary of the schedule the form currently builds.
    schedulePreview(): string {
      try {
        return this.scheduleLabel(this.buildSchedule());
      } catch {
        return '';
      }
    },
    timezoneOptions(): string[] {
      return listTimeZones(USER_TZ, this.form.timezone);
    },
    detectedTimezoneLabel(): string {
      return timeZoneLabel(USER_TZ);
    },
    selectedBrowserConnections(): IAuthorizableBrowserConnection[] {
      const selected = new Set(this.form.authorizedSkills);
      return this.authorizableSkills
        .filter((skill) => selected.has(skill.slug))
        .flatMap((skill) => skill.browser_connections ?? []);
    },
    selectedBrowserSkills(): IAuthorizableSkill[] {
      const selected = new Set(this.form.authorizedSkills);
      return this.authorizableSkills.filter(
        (skill) => selected.has(skill.slug) && skill.browser_connections !== undefined
      );
    },
    selectedBrowserConnection(): IAuthorizableBrowserConnection | undefined {
      return this.selectedBrowserConnections.find(
        (connection) => connection.connection_id === this.form.browserConnectionId
      );
    },
    triggerAccountChoices(): Array<{ connection_id: string; label: string }> {
      if (!this.triggerSelectionTask) return [];
      const accounts = this.authorizableSkills.flatMap((skill) =>
        Object.values(skill.connection_accounts ?? {}).flat()
      );
      return this.multipleAccountBindings(this.triggerSelectionTask).map((binding) => {
        const account = accounts.find(
          (item) =>
            item.connection_id === binding.connection_id && item.connector_identifier === binding.connector_identifier
        );
        return {
          connection_id: binding.connection_id,
          label: account?.label || account?.account_name || binding.connection_id
        };
      });
    },
    /** Connectors the selected skills need where the user holds MORE THAN ONE
     *  account — only those need a picker; a single account needs no choice
     *  and stays on the connector's default. */
    accountChoices(): Array<{ identifier: string; label: string; accounts: IAuthorizableConnectionAccount[] }> {
      const selected = new Set(this.form.authorizedSkills);
      // Key on the account's own `connector_identifier`, NOT the map key.
      // Skills declare bare names in their frontmatter (`connections: [zhihu]`)
      // so that's what the map is keyed by, but the server validates a binding
      // against the canonical identifier (`zhihu/zhihu`) — posting the bare
      // key back would fail every save.
      const byConnector = new Map<string, { label: string; accounts: IAuthorizableConnectionAccount[] }>();
      for (const skill of this.authorizableSkills) {
        if (!selected.has(skill.slug)) continue;
        for (const [key, accounts] of Object.entries(skill.connection_accounts ?? {})) {
          if (!accounts?.length) continue;
          const identifier = accounts[0].connector_identifier || key;
          if (accounts.length < 2 && !this.form.connectionAccounts[identifier]?.length) continue;
          if (!byConnector.has(identifier)) byConnector.set(identifier, { label: key, accounts });
        }
      }
      return [...byConnector.entries()].map(([identifier, { label, accounts }]) => ({ identifier, label, accounts }));
    }
  },
  watch: {
    taskSearch() {
      this.page = 1;
      // Invalidate immediately, before the debounce, so an older response cannot
      // replace results for the text the user is currently typing.
      this.tasksRequestId += 1;
      if (this.taskSearchTimer) clearTimeout(this.taskSearchTimer);
      this.loading = true;
      this.taskSearchTimer = setTimeout(() => {
        this.taskSearchTimer = null;
        void this.loadTasks();
      }, 250);
    },
    taskView(value: TaskView) {
      try {
        localStorage.setItem('scheduled-tasks-view', value);
      } catch {
        // Private browsing may disable storage; the current view still works.
      }
    },
    '$route.params.id': {
      handler(id: string | undefined) {
        void this.openTaskFromRoute(id);
      }
    },
    selection(selected: string | undefined) {
      this.showTriggerDialog = false;
      this.resetTriggerSelection();
      this.tasksRequestId += 1;
      if (this.taskSearchTimer) clearTimeout(this.taskSearchTimer);
      this.taskSearchTimer = null;
      this.tasks = [];
      this.tasksFailed = false;
      this.allRunsRequestId += 1;
      this.allRuns = [];
      this.allRunsCount = 0;
      this.allRunsPage = 1;
      this.allRunsLoading = false;
      this.allRunsFailed = false;
      this.runsFailed = false;
      this.taskLoading = false;
      this.taskLinkNotFound = false;
      this.runPollInFlight = false;
      this.runPollSeq += 1;
      this.stopRunPolling();
      this.taskCount = 0;
      this.page = 1;
      this.loading = false;
      this.connectorIconLoadId += 1;
      this.connectorCatalog = [];
      this.connectorSkills = [];
      this.connectorMcpServers = [];
      this.connectorTemplates = [];
      this.selectedTask = null;
      this.runs = [];
      this.runsRequestId += 1;
      if (!selected) return;
      if (this.activeTab === 'runs') void this.loadAllRuns();
      void this.loadTasks();
      if (this.$route?.params?.id) {
        void this.openTaskFromRoute(this.$route.params.id as string);
      }
    }
  },
  async mounted() {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    try {
      if (localStorage.getItem('scheduled-tasks-view') === 'rich') this.taskView = 'rich';
    } catch {
      // Keep the compact default when storage is unavailable.
    }
    if (isDesktop()) void this.loadDesktopContext();
    await this.loadTasks();
    if (this.$route?.params?.id) {
      await this.openTaskFromRoute(this.$route.params.id as string);
    }
    if (this.$route?.query?.template_category) this.openTemplateGallery();
  },
  unmounted() {
    this.tasksRequestId += 1;
    if (this.taskSearchTimer) clearTimeout(this.taskSearchTimer);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.stopRunPolling();
  },
  methods: {
    async loadConnectorIcons() {
      const loadId = ++this.connectorIconLoadId;
      if (!this.token || !this.tasks.length) return;
      const selection = this.selection;
      const token = this.token;
      const needsTemplates = this.tasks.some((task) => !!task.template_source);
      const [catalog, capabilities, templates] = await Promise.allSettled([
        connectionOperator.listCatalog({ sort: 'popular', limit: 200 }),
        scheduledTasksOperator.listAuthorizableCapabilities(token),
        needsTemplates ? scheduledTasksOperator.listTemplates(token) : Promise.resolve({ items: [] })
      ]);
      if (this.selection !== selection || this.connectorIconLoadId !== loadId) return;
      this.connectorCatalog = catalog.status === 'fulfilled' ? (catalog.value.data?.items ?? []) : [];
      this.connectorSkills = capabilities.status === 'fulfilled' ? capabilities.value.skills : [];
      this.connectorMcpServers = capabilities.status === 'fulfilled' ? capabilities.value.mcp_servers : [];
      this.connectorTemplates = templates.status === 'fulfilled' ? templates.value.items : [];
    },
    modelDisplayName(model: IChatModel): string {
      return resolveModelDisplayName(this.$store.getters?.site as ISite | undefined, model);
    },
    modelIdDisplayName(modelId: string): string {
      const model = findSavedChatModel(modelId);
      return model ? this.modelDisplayName(model) : modelId;
    },
    emptyForm(): TaskForm {
      return {
        name: '',
        question: '',
        model: CHAT_MODEL_NAME_GPT_5_6_SOL,
        scheduleType: 'daily',
        intervalValue: 4,
        intervalUnit: 'hour',
        hourlyMinute: 0,
        dailyTime: '09:00',
        weekday: 1,
        cronExpr: '0 9 * * *',
        timezone: USER_TZ,
        jitterSeconds: 60,
        triggerProbability: 1,
        authorizedSkills: [],
        authorizedMcpServers: [],
        browserConnectionId: '',
        connectionAccounts: {},
        authorizationExpiresAt: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
        maxTurns: DEFAULT_SCHEDULED_MAX_TURNS,
        execution: 'cloud',
        authorizedLocalTools: []
      };
    },
    // Fallback label when the user leaves the name field blank — derive from the prompt.
    deriveName(question: string): string {
      const firstLine = (question || '').trim().split('\n')[0].trim();
      return firstLine.length > 40 ? `${firstLine.slice(0, 40)}…` : firstLine || 'Scheduled Task';
    },
    async loadTasks(silent = false) {
      if (!this.token) {
        this.loading = false;
        return;
      }
      const requestId = ++this.tasksRequestId;
      if (!silent) this.loading = true;
      try {
        const { items, count } = await scheduledTasksOperator.listTasks(this.token, {
          search: this.taskSearch.trim() || undefined,
          offset: (this.page - 1) * this.pageSize,
          limit: this.pageSize
        });
        if (requestId !== this.tasksRequestId) return;
        const maxPage = Math.max(1, Math.ceil(count / this.pageSize));
        if (this.page > maxPage) {
          this.page = maxPage;
          await this.loadTasks(silent);
          return;
        }
        this.tasksFailed = false;
        this.tasks = items;
        this.taskCount = count;
        if (
          !this.connectorCatalog.length ||
          (items.some((task) => task.template_source) && !this.connectorTemplates.length)
        ) {
          void this.loadConnectorIcons();
        }
      } catch {
        if (requestId !== this.tasksRequestId) return;
        this.tasksFailed = true;
        ElMessage.error(this.$t('chat.scheduledTasks.loadError') as string);
      } finally {
        if (requestId === this.tasksRequestId) this.loading = false;
      }
    },
    async openTask(task: IScheduledTask) {
      if (this.selectedTask?.id === task.id && this.isTaskDetail) return;
      await this.$router.push({ name: ROUTE_CHAT_SCHEDULED_TASK_DETAIL, params: { id: task.id } });
    },
    async openTaskFromRoute(id: string | undefined) {
      if (!id) {
        this.taskLinkNotFound = false;
        this.taskLoading = false;
        this.selectedTask = null;
        this.runs = [];
        this.runsRequestId += 1;
        this.runsLoading = false;
        this.runPollFailures = 0;
        this.syncRunPolling();
        return;
      }
      if (!this.token) return;
      const selection = this.selection;
      const current = () => this.selection === selection && this.$route.params.id === id;
      this.taskLinkNotFound = false;
      this.taskLoading = true;
      this.selectedTask = null;
      this.runs = [];
      this.runsRequestId += 1;
      this.runPollFailures = 0;
      this.syncRunPolling();
      try {
        // Retrieve is owner-scoped on the server. It also supports direct URLs
        // for tasks outside the currently loaded page.
        const task =
          this.tasks.find((item) => item.id === id) ?? (await scheduledTasksOperator.getTask(this.token, id));
        if (!current()) return;
        this.activeTab = 'tasks';
        this.taskLoading = false;
        void this.$nextTick(() => this.$el?.scrollTo?.({ top: 0 }));
        await this.selectTask(task);
      } catch {
        if (current()) {
          this.selectedTask = null;
          this.taskLinkNotFound = true;
        }
      } finally {
        if (current()) this.taskLoading = false;
      }
    },
    closeTaskLink() {
      void this.$router.replace({ name: ROUTE_CHAT_SCHEDULED_TASKS });
    },
    async selectTask(task: IScheduledTask) {
      this.selectedTask = task;
      this.runPage = 1;
      await this.loadTaskRuns(task.id);
    },
    /** @param silent background poll refresh — see `loadAllRuns`. */
    async loadTaskRuns(taskId: string, silent = false) {
      if (!this.token) return;
      const requestId = ++this.runsRequestId;
      // A deliberate load is the user retrying; give the breaker a fresh start.
      if (!silent) {
        this.runsLoading = true;
        this.runPollFailures = 0;
      }
      try {
        const items = await scheduledTasksOperator.listRuns(this.token, taskId);
        // Drop the response if the detail route closed, moved to another task, or a
        // newer request overtook this one mid-flight.
        if (requestId !== this.runsRequestId) return;
        if (this.selectedTask?.id !== taskId) return;
        this.runsFailed = false;
        this.runs = items;
        this.runPollFailures = 0;
      } catch {
        if (requestId !== this.runsRequestId) return;
        this.runsFailed = true;
        this.runPollFailures += 1;
        if (!silent) ElMessage.error(this.$t('chat.scheduledTasks.loadError') as string);
      } finally {
        // Guarded: a stale response must not clear the skeleton or re-evaluate
        // polling on behalf of the request that superseded it.
        if (requestId === this.runsRequestId) {
          this.runsLoading = false;
          this.syncRunPolling();
        }
      }
    },
    onPageChange(p: number) {
      this.page = p;
      void this.loadTasks();
    },
    switchTab(tab: ScheduledTab) {
      if (this.activeTab === tab) return;
      this.activeTab = tab;
      // Always refetch on entry: runs land in the background from the scheduler,
      // and task renames/deletes change the task_name tag on existing rows.
      if (tab === 'runs') void this.loadAllRuns();
      else this.stopRunPolling();
    },
    onStatusFilter(status: RunStatusFilter) {
      if (this.allRunsStatus === status) return;
      this.allRunsStatus = status;
      this.allRunsPage = 1;
      void this.loadAllRuns();
    },
    onAllRunsPageChange(p: number) {
      this.allRunsPage = p;
      void this.loadAllRuns();
    },
    /** @param silent background poll refresh — keep the current rows visible
     *  instead of flashing the skeleton, and stay quiet on failure. */
    async loadAllRuns(silent = false) {
      if (!this.token) return;
      const requestId = ++this.allRunsRequestId;
      // A deliberate load is the user retrying; give the breaker a fresh start.
      if (!silent) {
        this.allRunsLoading = true;
        this.runPollFailures = 0;
      }
      try {
        const { items, count } = await scheduledTasksOperator.listAllRuns(this.token, {
          status: this.allRunsStatus === 'all' ? undefined : this.allRunsStatus,
          offset: (this.allRunsPage - 1) * this.allRunsPageSize,
          limit: this.allRunsPageSize
        });
        // Drop the response if the user changed filter/page mid-flight.
        if (requestId !== this.allRunsRequestId) return;
        this.allRunsFailed = false;
        this.allRuns = items;
        this.allRunsCount = count;
        this.runPollFailures = 0;
      } catch {
        if (requestId !== this.allRunsRequestId) return;
        this.allRunsFailed = true;
        this.runPollFailures += 1;
        // A poll runs unattended; a transient network blip shouldn't spray
        // toasts at a user who never asked for this request.
        if (!silent) ElMessage.error(this.$t('chat.scheduledTasks.loadError') as string);
      } finally {
        if (requestId === this.allRunsRequestId) {
          this.allRunsLoading = false;
          this.syncRunPolling();
        }
      }
    },
    onRunPageChange(p: number) {
      this.runPage = p;
    },
    /** Rows currently on screen. */
    visibleRuns(): IScheduledRun[] {
      return this.selectedTask ? this.runs : this.activeTab === 'runs' ? this.allRuns : [];
    },
    /** Start or stop polling to match what's on screen. Safe to call often —
     *  it's the single owner of the timer's lifecycle. */
    syncRunPolling() {
      const now = Date.now();
      const wanted =
        !!this.token &&
        this.runPollFailures < RUN_POLL_MAX_FAILURES &&
        this.visibleRuns().some((run) => isRunWorthPolling(run, now));
      if (!wanted || document.hidden) {
        this.stopRunPolling();
        return;
      }
      if (this.runPollTimer) return;
      this.runPollTimer = setInterval(() => void this.pollRuns(), RUN_POLL_INTERVAL_MS);
    },
    stopRunPolling() {
      if (!this.runPollTimer) return;
      clearInterval(this.runPollTimer);
      this.runPollTimer = null;
    },
    async pollRuns() {
      // No token (session ended, logged out in another tab) means every load
      // returns before its `try`, so nothing downstream would ever disarm the
      // timer or trip the breaker — stop here instead of spinning.
      if (!this.token) {
        this.stopRunPolling();
        return;
      }
      // Skip this tick rather than queue a second request behind a slow one.
      // Tracked separately from the `loading` flags, which a silent poll
      // deliberately leaves alone — so they can't serve as the in-flight guard.
      if (this.runPollInFlight) return;
      const seq = ++this.runPollSeq;
      this.runPollInFlight = true;
      try {
        if (this.selectedTask) {
          await this.loadTaskRuns(this.selectedTask.id, true);
        } else if (this.activeTab === 'runs') {
          await this.loadAllRuns(true);
        } else {
          this.stopRunPolling();
        }
      } finally {
        // Only the newest poll may release the guard. A stalled poll that was
        // abandoned on refocus settles later, and would otherwise unlock on
        // behalf of the poll that replaced it — letting requests stack up.
        if (seq === this.runPollSeq) this.runPollInFlight = false;
      }
    },
    onVisibilityChange() {
      // Pause in a background tab; on return, refresh at once rather than
      // waiting out a full interval on rows that may be stale by minutes.
      if (document.hidden) this.stopRunPolling();
      else {
        // Coming back is a fresh start: whatever failed while away may well
        // have been the sleeping tab itself. Clearing the in-flight guard too
        // means a request that never settled despite its timeout can't wedge
        // the poller for the life of the page.
        this.runPollFailures = 0;
        this.runPollInFlight = false;
        void this.pollRuns();
        // `pollRuns` re-arms via its load call, but only if it reaches one —
        // an early return (no token, wrong tab) would otherwise leave the
        // timer disarmed with no path back.
        this.syncRunPolling();
      }
    },
    openTemplateGallery() {
      if (this.saving || this.managementOnly) return;
      this.templateInitialCategory = String(this.$route.query.template_category ?? '');
      this.showTemplateWizard = true;
    },
    onCreateCommand(command: string) {
      if (command === 'custom') this.openCreate();
      else this.openTemplateGallery();
    },
    onTemplateCreated() {
      this.page = 1;
      void this.loadTasks(true);
    },
    openCreate() {
      if (this.saving || this.managementOnly) return;
      this.editingTask = null;
      this.form = this.emptyForm();
      this.ensureVisibleFormModel();
      this.showCreateDialog = true;
      void this.loadDesktopContext();
    },
    ensureVisibleFormModel() {
      const models = this.modelGroups.flatMap((group) => group.models);
      if (!models.some((model) => model.name === this.form.model)) this.form.model = models[0]?.name ?? this.form.model;
    },
    /**
     * Load this machine's identity and local tool inventory.
     *
     * Both come from the Electron bridge, so on web/mobile this is a no-op and
     * `canRunLocally` stays false. Failures are swallowed: not being able to
     * offer local execution is a missing option, not an error worth a toast.
     */
    async loadDesktopContext() {
      if (!isDesktop()) return;
      const scheduler = desktopBridge()?.scheduler;
      if (scheduler) {
        try {
          this.deviceIdentity = await scheduler.identity();
        } catch {
          this.deviceIdentity = null;
        }
      }
      try {
        this.localToolSpecs = ((await localExec()?.listTools()) ?? []) as LocalToolSpec[];
      } catch {
        this.localToolSpecs = [];
      }
    },
    closeTaskDialog() {
      if (this.saving) return;
      this.showCreateDialog = false;
    },
    // Reverse of buildSchedule() + the policy hydration: turn a saved task back
    // into an editable form. Shared by openEdit and openDuplicate.
    taskToForm(task: IScheduledTask): TaskForm {
      const s = task.schedule;
      let scheduleType: TaskForm['scheduleType'] = 'cron';
      let intervalValue = 4;
      let intervalUnit: TaskForm['intervalUnit'] = 'hour';
      let hourlyMinute = 0;
      let dailyTime = '09:00';
      let cronExpr = '0 9 * * *';
      let weekday = 1;
      if (s.type === 'cron') {
        cronExpr = s.cron;
        const [min, hour, dom, mon, dow] = s.cron.split(/\s+/);
        const isNum = (v: string) => /^\d+$/.test(v);
        if (dom === '*' && mon === '*' && dow === '*' && hour === '*' && isNum(min)) {
          // "M * * * *" → at minute M of every hour.
          scheduleType = 'hourly';
          hourlyMinute = Number(min);
        } else if (dom === '*' && mon === '*' && dow === '*' && isNum(hour) && isNum(min)) {
          scheduleType = 'daily';
          dailyTime = `${hour.padStart(2, '0')}:${min.padStart(2, '0')}`;
        } else if (dom === '*' && mon === '*' && isNum(dow) && isNum(hour) && isNum(min)) {
          scheduleType = 'weekly';
          weekday = Number(dow);
          dailyTime = `${hour.padStart(2, '0')}:${min.padStart(2, '0')}`;
        }
      } else if (s.type === 'interval') {
        scheduleType = 'interval';
        const sec = s.interval_seconds;
        if (sec % 86400 === 0) {
          intervalUnit = 'day';
          intervalValue = sec / 86400;
        } else if (sec % 3600 === 0) {
          intervalUnit = 'hour';
          intervalValue = sec / 3600;
        } else {
          intervalUnit = 'minute';
          intervalValue = Math.max(1, Math.round(sec / 60));
        }
      }
      return {
        name: task.name,
        question: task.template.question,
        model: task.template.model,
        scheduleType,
        intervalValue,
        intervalUnit,
        hourlyMinute,
        dailyTime,
        weekday,
        cronExpr,
        timezone: s.tz || USER_TZ,
        jitterSeconds: task.jitter_seconds ?? 60,
        triggerProbability: task.trigger_probability ?? 1,
        authorizedSkills: task.unattended_policy?.allowed_skills || [],
        authorizedMcpServers: task.unattended_policy?.allowed_mcp_servers || [],
        browserConnectionId: task.unattended_policy?.browser_connections?.[0]?.connection_id ?? '',
        connectionAccounts: (task.unattended_policy?.connection_bindings ?? []).reduce<Record<string, string[]>>(
          (accounts, binding) => {
            (accounts[binding.connector_identifier] ??= []).push(binding.connection_id);
            return accounts;
          },
          {}
        ),
        authorizationExpiresAt: task.unattended_policy?.expires_at ?? Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
        maxTurns: task.template.max_turns ?? DEFAULT_SCHEDULED_MAX_TURNS,
        // Absent on tasks created before local mode — they are all cloud tasks.
        execution: task.execution === 'local' ? 'local' : 'cloud',
        authorizedLocalTools: task.unattended_policy?.allowed_local_tools || []
      };
    },
    openEdit(task: IScheduledTask) {
      this.editingTask = task;
      this.form = this.taskToForm(task);
      this.showCreateDialog = true;
      void this.loadAuthorizableSkills();
      void this.loadDesktopContext();
    },
    // Prefill the create form from an existing task. Deliberately opens the
    // dialog instead of creating straight away: the backend forces new tasks to
    // `enabled` and registers them with the scheduler before the response
    // lands, so a silent copy could fire once before the user could review it.
    openDuplicate(task: IScheduledTask) {
      if (this.saving || this.managementOnly) return;
      this.editingTask = null;
      this.form = {
        ...this.taskToForm(task),
        name: this.nextCopyName(task.name),
        // A copy is a fresh grant. Inheriting the original's expiry would let an
        // old task produce a new one that is already expired — the backend only
        // clamps expiry downward, and an expired policy drops all skills at run
        // time with nothing surfaced to the user.
        authorizationExpiresAt: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60
      };
      this.ensureVisibleFormModel();
      this.showCreateDialog = true;
      void this.loadAuthorizableSkills();
      void this.loadDesktopContext();
    },
    // "Report" → "Report 2", skipping names already taken so duplicating the
    // same task twice doesn't produce two identical labels. The suffix is always
    // appended to the full name: stripping a trailing number to avoid "X 2 2"
    // needs a heuristic, and every version of it eventually eats a real number
    // (a task literally named "Weekly report 2026" alongside "Weekly report").
    // Names are not unique server-side, so never destroying one wins over pretty.
    nextCopyName(name: string): string {
      const base = (name || '').trim() || (this.$t('chat.scheduledTasks.title') as string);
      const taken = new Set(this.tasks.map((t) => t.name));
      // The name input's maxlength is 80 UTF-16 code units, so budget in units —
      // going over would let the browser silently clip the suffix and hand back a
      // duplicate name. Step by code point so an emoji is never split in half.
      const build = (n: number) => {
        const suffix = ` ${n}`;
        const budget = 80 - suffix.length;
        if (base.length <= budget) return `${base}${suffix}`;
        let head = '';
        for (const ch of base) {
          if (head.length + ch.length > budget) break;
          head += ch;
        }
        return `${head}${suffix}`;
      };
      // Collide-check the FINAL (already truncated) name — checking the untruncated
      // one would let a capped name repeat forever.
      let n = 2;
      while (taken.has(build(n))) n += 1;
      return build(n);
    },
    buildSchedule(): IScheduleSpec {
      const { scheduleType, intervalValue, intervalUnit, hourlyMinute, dailyTime, weekday, cronExpr, timezone } =
        this.form;
      if (scheduleType === 'interval') {
        const unitSeconds = intervalUnit === 'day' ? 86400 : intervalUnit === 'hour' ? 3600 : 60;
        // Scheduler's finest cadence is 60s; guard against sub-minute intervals.
        const seconds = Math.max(60, Math.round(intervalValue) * unitSeconds);
        return { type: 'interval', interval_seconds: seconds, tz: timezone };
      }
      if (scheduleType === 'hourly') {
        const m = Math.min(59, Math.max(0, Math.round(hourlyMinute)));
        return { type: 'cron', cron: `${m} * * * *`, tz: timezone };
      }
      if (scheduleType === 'daily') {
        const [h, m] = dailyTime.split(':');
        return { type: 'cron', cron: `${m} ${h} * * *`, tz: timezone };
      }
      if (scheduleType === 'weekly') {
        const [h, m] = dailyTime.split(':');
        return { type: 'cron', cron: `${m} ${h} * * ${weekday}`, tz: timezone };
      }
      return { type: 'cron', cron: cronExpr, tz: timezone };
    },
    preserveScheduleWindow(schedule: IScheduleSpec): IScheduleSpec {
      const task = this.editingTask;
      if (!task) return schedule;
      const previous = this.taskToForm(task);
      const fields: (keyof TaskForm)[] = [
        'scheduleType',
        'intervalValue',
        'intervalUnit',
        'hourlyMinute',
        'dailyTime',
        'weekday',
        'cronExpr'
      ];
      // Preserve precise intervals, one-shot times and staggered start/end
      // bounds when editing only the prompt, jitter or other metadata.
      if (fields.every((field) => this.form[field] === previous[field])) {
        return { ...task.schedule, tz: this.form.timezone };
      }
      if (schedule.type !== 'once' && task.schedule.type !== 'once') {
        return {
          ...schedule,
          ...(task.schedule.starts_at !== undefined ? { starts_at: task.schedule.starts_at } : {}),
          ...(task.schedule.ends_at !== undefined ? { ends_at: task.schedule.ends_at } : {})
        };
      }
      return schedule;
    },
    async saveTask() {
      if (!this.form.question.trim()) {
        ElMessage.warning(this.$t('chat.scheduledTasks.form.required') as string);
        return;
      }
      if (!isValidTimeZone(this.form.timezone)) {
        ElMessage.warning(this.$t('chat.scheduledTasks.form.timezoneInvalid') as string);
        return;
      }
      if (
        this.form.execution === 'cloud' &&
        (!Number.isSafeInteger(this.form.jitterSeconds) || this.form.jitterSeconds < 0)
      ) {
        ElMessage.warning(this.$t('chat.scheduledTasks.form.jitterInvalid') as string);
        return;
      }
      if (
        !Number.isFinite(this.form.triggerProbability) ||
        this.form.triggerProbability < 0 ||
        this.form.triggerProbability > 1
      ) {
        ElMessage.warning(this.$t('chat.scheduledTasks.form.triggerProbabilityInvalid') as string);
        return;
      }
      // Connection/browser bindings below are rebuilt from authorizableSkills;
      // saving before openEdit's load lands would ship none and wipe the ones
      // already stored (the server $sets the policy wholesale). Hold `saving`
      // across the wait so New/Cancel can't swap the form out mid-flight.
      const editingBefore = this.editingTask;
      this.saving = true;
      let loaded: boolean;
      try {
        loaded = await this.loadAuthorizableSkills();
      } finally {
        this.saving = false;
      }
      // A failed load leaves the list empty, which would rebuild the bindings
      // as "none" — abort instead of destroying the stored ones.
      if (!loaded) return;
      // Cancel closed the dialog, or New/Edit swapped the target, while we waited.
      if (!this.showCreateDialog || this.editingTask !== editingBefore) return;
      if (this.form.authorizedSkills.length > 0 || this.form.authorizedMcpServers.length > 0) {
        try {
          await ElMessageBox.confirm(
            this.authorizationConfirmText(),
            this.$t('chat.scheduledTasks.form.skillsConfirmTitle') as string,
            {
              type: 'warning',
              confirmButtonText: this.$t('common.button.confirm') as string,
              cancelButtonText: this.$t('common.button.cancel') as string
            }
          );
        } catch {
          // User declined the skill/MCP authorization warning — abort quietly,
          // it is a cancellation, not an error.
          return;
        }
      }
      const authorizedSkills = [...this.form.authorizedSkills];
      const authorizedMcpServers = [...this.form.authorizedMcpServers];
      let browserConnections: IScheduledBrowserBinding[] | undefined;
      if (this.selectedBrowserSkills.length) {
        const connection = this.selectedBrowserConnection;
        if (!connection || !connection.online || !connection.compatible) {
          ElMessage.error(this.$t('chat.scheduledTasks.form.browserBindingInvalid') as string);
          return;
        }
        browserConnections = [
          {
            connection_id: connection.connection_id,
            connection_revision: connection.connection_revision,
            device_id: connection.device_id,
            wire_contract_digest: connection.wire_contract_digest,
            policy_digest: connection.policy_digest
          }
        ];
      }
      // Which account of each connector this task runs as. Left empty for
      // connectors where the user only has one account (or hasn't picked),
      // which makes the run fall back to that connector's default account.
      // Derived from the currently-relevant choices, not the raw form map, so
      // deselecting a skill drops its binding instead of shipping a stale one.
      // Also drops a saved account that no longer exists — otherwise the task
      // would be unsavable with no picker rendered to clear it.
      const connectionBindings = this.accountChoices.flatMap((choice) =>
        (this.form.connectionAccounts[choice.identifier] ?? [])
          .filter((id) => choice.accounts.some((account) => account.connection_id === id))
          .map((id) => ({ connector_identifier: choice.identifier, connection_id: id }))
      );
      const authorizedLocalTools = this.form.execution === 'local' ? [...this.form.authorizedLocalTools] : [];
      const payload: ScheduledTaskPayload = {
        name: this.form.name.trim() || this.deriveName(this.form.question),
        schedule: this.preserveScheduleWindow(this.buildSchedule()),
        ...(this.form.execution === 'cloud' ? { jitter_seconds: this.form.jitterSeconds } : {}),
        trigger_probability: this.form.triggerProbability,
        template: {
          model: this.form.model,
          question: this.form.question,
          skills: authorizedSkills,
          mcp_servers: authorizedMcpServers,
          max_turns: this.form.maxTurns
        },
        // Display-only provenance; the backend also defaults it, but sending it
        // means a task created on desktop is labelled as such even when it runs
        // in the cloud.
        created_surface: getSurface(),
        ...(this.form.execution === 'local' && this.deviceIdentity
          ? {
              execution: 'local' as const,
              device_id: this.deviceIdentity.device_id,
              device_name: this.deviceIdentity.device_name
            }
          : {}),
        unattended_policy:
          authorizedSkills.length || authorizedMcpServers.length || authorizedLocalTools.length
            ? {
                allowed_skills: authorizedSkills,
                allowed_mcp_servers: authorizedMcpServers,
                ...(authorizedLocalTools.length ? { allowed_local_tools: authorizedLocalTools } : {}),
                browser_connections: browserConnections,
                connection_bindings: connectionBindings.length ? connectionBindings : undefined,
                expires_at: this.form.authorizationExpiresAt
              }
            : { allowed_skills: [], allowed_mcp_servers: [] }
      };
      await this.submitTask(payload, false);
    },
    async unbindDevice() {
      if (
        !(await ElMessageBox.confirm(String(this.$t('chat.scheduledTasks.unpairConfirm'))).then(
          () => true,
          () => false
        ))
      )
        return;
      const ok = await desktopBridge()?.scheduler?.unbindDevice?.();
      await this.loadDesktopContext();
      if (!ok) ElMessage.error(String(this.$t('chat.scheduledTasks.loadError')));
    },
    async confirmGrant(token: string, local: boolean) {
      if (
        !(await ElMessageBox.confirm(
          String(this.$t(local ? 'chat.scheduledTasks.deviceConsent' : 'chat.scheduledTasks.consent'))
        ).then(
          () => true,
          () => false
        ))
      )
        return false;
      if (local) {
        const scheduler = desktopBridge()?.scheduler;
        const device = this.deviceIdentity?.device_id;
        if (
          !this.canRunLocally ||
          !device ||
          !scheduler?.bindDevice ||
          (this.editingTask && this.editingTask.device_id !== device)
        ) {
          ElMessage.warning(String(this.$t('chat.scheduledTasks.triggerWrongDevice')));
          return false;
        }
        const { proof, account, credentialId } = await scheduledConsent(token, 'device', device);
        if (!(await scheduler.bindDevice(proof, account, credentialId, window.location.hostname)))
          throw new Error('Pairing failed');
        await this.loadDesktopContext();
      }
      return true;
    },
    async submitTask(payload: ScheduledTaskPayload, force: boolean) {
      this.saving = true;
      // A pending "skill not bound" prompt to raise AFTER `saving` is reset,
      // so the confirm dialog is interactive rather than stuck behind a spinner.
      let notActive: IScheduledTaskCapabilityDetail | null = null;
      try {
        const token = this.token!;
        const delegate = isApiToken(token) && scheduledEnabled();
        const editId = this.editingTask?.id;
        if (delegate && !(await this.confirmGrant(token, this.form.execution === 'local'))) return;
        if (editId) {
          const updated = delegate
            ? await scheduledTasksOperator.updateTask(token, editId, payload, force, true)
            : await scheduledTasksOperator.updateTask(token, editId, payload, force);
          // Patch the edited row in place — no full reload / skeleton flash.
          const idx = this.tasks.findIndex((t) => t.id === editId);
          if (idx !== -1) this.tasks[idx] = updated;
          if (this.selectedTask?.id === editId) this.selectedTask = updated;
        } else {
          if (delegate) await scheduledTasksOperator.createTask(token, payload, force, true);
          else await scheduledTasksOperator.createTask(token, payload, force);
          this.page = 1;
        }
        ElMessage.success(this.$t('chat.scheduledTasks.saveSuccess') as string);
        await this.loadTasks(true);
        this.showCreateDialog = false;
        this.editingTask = null;
        this.form = this.emptyForm();
      } catch (error) {
        // On an already-forced retry, don't loop on the same gate — surface it.
        notActive = force ? null : extractSkillNotActive(error);
        if (!notActive) {
          ElMessage.error(this.$t('chat.scheduledTasks.loadError') as string);
        }
      } finally {
        this.saving = false;
      }
      if (notActive) {
        if (this.selectedBrowserSkills.length) return;
        const proceed = await this.confirmForceSkill(notActive);
        if (proceed) await this.submitTask(payload, true);
      }
    },
    async confirmForceSkill(detail: IScheduledTaskCapabilityDetail): Promise<boolean> {
      const name = this.capabilityLabel(detail.slug);
      try {
        await ElMessageBox.confirm(
          this.$t('chat.scheduledTasks.form.skillNotActiveMessage', { name }) as string,
          this.$t('chat.scheduledTasks.form.skillNotActiveTitle') as string,
          {
            type: 'warning',
            confirmButtonText: this.$t('chat.scheduledTasks.form.skillNotActiveForce') as string,
            cancelButtonText: this.$t('common.button.cancel') as string
          }
        );
        return true;
      } catch {
        return false;
      }
    },
    // Resolve a capability slug to a human label, falling back to the raw slug
    // (a not-bound skill won't be in the authorizable lists).
    capabilityLabel(slug: string): string {
      const skill = this.authorizableSkills.find((s) => s.slug === slug);
      if (skill) return skill.name || skill.slug;
      const mcp = this.authorizableMcpServers.find((s) => s.slug === slug);
      if (mcp) return mcp.name || mcp.slug;
      return slug;
    },
    /** Resolves true when the capability list is loaded (or already was).
     *  saveTask rebuilds bindings from it, so a false here must abort the save
     *  rather than ship an empty list the server would $set over the stored one. */
    async loadAuthorizableSkills(force = false): Promise<boolean> {
      // Callers that arrive mid-flight must await the SAME request, not return
      // early — saveTask reads authorizableSkills to rebuild connection/browser
      // bindings, and an empty list there silently drops the saved ones.
      if (this.skillsInflight) return this.skillsInflight;
      // No token: nothing to load and nothing to wipe. Report success so the
      // save proceeds to submitTask, which surfaces the auth failure — aborting
      // silently here would turn Save into a dead button.
      if (!this.token) return true;
      if (!force && (this.authorizableSkills.length || this.authorizableMcpServers.length)) return true;
      this.skillsLoading = true;
      this.skillsInflight = (async () => {
        try {
          const capabilities = await scheduledTasksOperator.listAuthorizableCapabilities(this.token!);
          this.authorizableSkills = capabilities.skills;
          this.authorizableMcpServers = capabilities.mcp_servers;
          return true;
        } catch {
          ElMessage.error(this.$t('chat.scheduledTasks.loadError') as string);
          return false;
        } finally {
          this.skillsLoading = false;
          this.skillsInflight = null;
        }
      })();
      return this.skillsInflight;
    },
    onSkillSelectVisible(visible: boolean) {
      if (visible) void this.loadAuthorizableSkills(true);
    },
    skillLabel(skill: IAuthorizableSkill) {
      return skill.name || skill.slug;
    },
    mcpServerLabel(server: IAuthorizableMcpServer) {
      return server.name || server.slug;
    },
    authorizationConfirmText() {
      const selected = new Set(this.form.authorizedSkills);
      const selectedMcp = new Set(this.form.authorizedMcpServers);
      const names = this.authorizableSkills
        .filter((skill) => selected.has(skill.slug))
        .map((skill) => this.skillLabel(skill));
      const mcpNames = this.authorizableMcpServers
        .filter((server) => selectedMcp.has(server.slug))
        .map((server) => this.mcpServerLabel(server));
      return this.$t('chat.scheduledTasks.form.skillsConfirm', {
        count: selected.size + selectedMcp.size,
        skills: [...names, ...mcpNames].length
          ? [...names, ...mcpNames].join(', ')
          : [...Array.from(selected), ...Array.from(selectedMcp)].join(', ')
      }) as string;
    },
    async toggleState(task: IScheduledTask, enabled: boolean) {
      if (this.togglingIds.includes(task.id)) return;
      this.togglingIds.push(task.id);
      const idx = this.tasks.findIndex((t) => t.id === task.id);
      const nextState = enabled ? 'enabled' : 'disabled';
      // Reflect the switch immediately and patch just this row in place — no
      // full-list reload / skeleton flash. Revert if the backend rejects it.
      if (idx !== -1) this.tasks[idx] = { ...task, state: nextState };
      if (this.selectedTask?.id === task.id) this.selectedTask = { ...task, state: nextState };
      try {
        const token = this.token!;
        const renew = enabled && task.template_source && task.execution_mode === 'delegated';
        if (renew && !(await this.confirmGrant(token, false))) {
          if (idx !== -1) this.tasks[idx] = task;
          if (this.selectedTask?.id === task.id) this.selectedTask = task;
          return;
        }
        const updated = renew
          ? await scheduledTasksOperator.updateTask(token, task.id, { state: 'enabled' }, false, true)
          : enabled && task.template_source
            ? await scheduledTasksOperator.enableTemplateTask(this.token!, task.id)
            : await scheduledTasksOperator.updateTask(this.token!, task.id, { state: nextState });
        if (idx !== -1) this.tasks[idx] = updated;
        if (this.selectedTask?.id === task.id) this.selectedTask = updated;
      } catch {
        if (idx !== -1) this.tasks[idx] = { ...task, state: task.state };
        if (this.selectedTask?.id === task.id) this.selectedTask = task;
        const key =
          enabled && task.template_source ? 'chat.scheduledTemplates.enableFailed' : 'chat.scheduledTasks.loadError';
        ElMessage.error(this.$t(key) as string);
      } finally {
        this.togglingIds = this.togglingIds.filter((id) => id !== task.id);
      }
    },
    /**
     * Run a task now.
     *
     * A local task MUST go through this device's daemon. The cloud's `trigger`
     * action runs the agent loop through a server-side loopback with no client
     * attached, so a local task fired that way reaches the model with none of
     * its authorized local tools — it can only answer that it cannot see the
     * machine, and the outcome judge (correctly) records a failure.
     */
    async triggerNow(task: IScheduledTask) {
      if (this.triggeringId) return;
      if (task.execution !== 'local' && this.multipleAccountBindings(task).length > 1) {
        this.triggerSelectionTask = task;
        this.triggerConnectionIds = [];
        this.showTriggerDialog = true;
        void this.loadAuthorizableSkills(true);
        return;
      }
      await this.runTaskNow(task);
    },
    resetTriggerSelection() {
      this.triggerSelectionTask = null;
      this.triggerConnectionIds = [];
    },
    async confirmTriggerAccounts() {
      const task = this.triggerSelectionTask;
      if (!task || !this.triggerConnectionIds.length || this.triggeringId) return;
      const ids = [...this.triggerConnectionIds];
      this.showTriggerDialog = false;
      this.resetTriggerSelection();
      await this.runTaskNow(task, ids);
    },
    async runTaskNow(task: IScheduledTask, connectionIds?: string[]) {
      if (this.triggeringId) return;
      this.triggeringId = task.id;
      try {
        let conversationId: string | undefined;
        if (task.execution === 'local') {
          const runNow = desktopBridge()?.scheduler?.runNow;
          if (!runNow) {
            // Right task, wrong machine (or a web tab): the cloud cannot stand
            // in for the device here, so say so rather than run it wrongly.
            ElMessage.warning(this.$t('chat.scheduledTasks.triggerLocalUnavailable') as string);
            return;
          }
          const result = await runNow(task.id);
          if (!result?.ok) {
            const key =
              result?.reason === 'not_on_this_device'
                ? 'chat.scheduledTasks.triggerWrongDevice'
                : result?.reason === 'signed_out'
                  ? 'chat.scheduledTasks.triggerSignedOut'
                  : result?.reason === 'already_running'
                    ? 'chat.scheduledTasks.triggerAlreadyRunning'
                    : 'chat.scheduledTasks.triggerError';
            ElMessage.warning(this.$t(key) as string);
            return;
          }
          if (result.skipped) {
            ElMessage.info(this.$t('chat.scheduledTasks.run.reason.probability_skipped') as string);
            await this.showTriggeredTaskRuns(task);
            return;
          }
          conversationId = result.conversation_id;
        } else {
          const result = connectionIds
            ? await scheduledTasksOperator.triggerTask(this.token!, task.id, connectionIds)
            : await scheduledTasksOperator.triggerTask(this.token!, task.id);
          if ((result?.runs?.length ?? 0) > 1 || (result?.skipped_count ?? 0) > 0) {
            const triggered = result.triggered_count ?? result.runs?.length ?? 0;
            const skipped = result.skipped_count ?? 0;
            const message = this.$t('chat.scheduledTasks.triggerSummary', { triggered, skipped }) as string;
            if (triggered) ElMessage.success(message);
            else ElMessage.info(message);
            await this.showTriggeredTaskRuns(task);
            return;
          }
          conversationId = result?.conversation_id;
        }
        if (conversationId) {
          const modelGroup = findSavedChatModel(task.template.model)?.modelGroup;
          this.openConversation(conversationId, modelGroup);
          return;
        }
        ElMessage.success(this.$t('chat.scheduledTasks.triggerSuccess') as string);
        // If the detail page is open on this task, refresh it so the
        // freshly-queued run shows up right away.
        if (this.selectedTask?.id === task.id) {
          this.runPage = 1;
          await this.loadTaskRuns(task.id);
        } else if (this.activeTab === 'runs') {
          // Same for the global feed — the new run belongs at its top.
          await this.loadAllRuns(true);
        }
      } catch {
        ElMessage.error(this.$t('chat.scheduledTasks.triggerError') as string);
      } finally {
        this.triggeringId = '';
      }
    },
    async confirmDelete(task: IScheduledTask) {
      await ElMessageBox.confirm(this.$t('chat.scheduledTasks.deleteConfirm', { name: task.name }) as string, {
        type: 'warning'
      });
      try {
        await scheduledTasksOperator.deleteTask(this.token!, task.id);
        // Drop the row locally — no full reload / skeleton flash.
        this.tasks = this.tasks.filter((t) => t.id !== task.id);
        if (this.selectedTask?.id === task.id) this.closeTaskLink();
        await this.loadTasks(true);
      } catch {
        ElMessage.error(this.$t('chat.scheduledTasks.loadError') as string);
      }
    },
    openRun(run: IScheduledRun) {
      if (!run.conversation_id) return;
      this.openConversation(run.conversation_id, run.conversation_model_group);
    },
    openConversation(conversationId: string, runGroup?: string) {
      // The route prefix must be a chat group that actually owns a
      // /<group>/conversations/:id route. Prefer the run's own conversation
      // group when it is one we can open; otherwise fall back to the current
      // chat group (a modelGroup object — use its `.name`), then to chatgpt.
      const known: string[] = this.modelGroups.map((g) => g.name);
      const fallback = this.$store.state.chat?.modelGroup?.name || 'chatgpt';
      const modelGroup = runGroup && (known.length === 0 || known.includes(runGroup)) ? runGroup : fallback;
      void this.$router.push(`/${modelGroup}/conversations/${encodeURIComponent(conversationId)}`);
    },
    stateTagType(state: string) {
      return state === 'enabled' ? 'success' : state === 'error' ? 'danger' : 'info';
    },
    runTagType(status: string) {
      // `indeterminate` is not a failure — the judge only failed to prove the
      // outcome. Rendering it red made four live-published runs read as broken.
      // `skipped` likewise: the machine was off, which says nothing about the
      // task's health.
      if (status === 'success') return 'success';
      if (status === 'failed') return 'danger';
      if (status === 'indeterminate') return 'info';
      if (status === 'skipped') return 'info';
      return 'warning';
    },
    probabilityPercent(task: IScheduledTask) {
      return Math.round((task.trigger_probability ?? 1) * 10000) / 100;
    },
    async showTriggeredTaskRuns(task: IScheduledTask) {
      if (this.selectedTask?.id === task.id) {
        this.runPage = 1;
        await this.loadTaskRuns(task.id);
      } else {
        await this.openTask(task);
      }
    },
    accountSelectionLimit(identifier: string) {
      const anotherMultiple = Object.entries(this.form.connectionAccounts).some(
        ([connector, accounts]) => connector !== identifier && accounts.length > 1
      );
      return this.form.execution === 'local' || anotherMultiple ? 1 : 100;
    },
    accountRunCount(task: IScheduledTask) {
      const counts = new Map<string, Set<string>>();
      for (const binding of task.unattended_policy?.connection_bindings ?? []) {
        const ids = counts.get(binding.connector_identifier) ?? new Set<string>();
        ids.add(binding.connection_id);
        counts.set(binding.connector_identifier, ids);
      }
      return Math.max(1, ...[...counts.values()].map((ids) => ids.size));
    },
    multipleAccountBindings(task: IScheduledTask) {
      const groups = new Map<string, IScheduledConnectionBinding[]>();
      for (const binding of task.unattended_policy?.connection_bindings ?? []) {
        const group = groups.get(binding.connector_identifier) ?? [];
        if (!group.some((item) => item.connection_id === binding.connection_id)) group.push(binding);
        groups.set(binding.connector_identifier, group);
      }
      return [...groups.values()].find((group) => group.length > 1) ?? [];
    },
    // Which account the run posted as, e.g. `zhihu · Germey`. The name half is
    // resolved server-side and disappears once the account is deleted, so fall
    // back to the connector alone rather than rendering a dangling separator.
    accountTagText(account: IRunConnectionAccount) {
      const connector = account.provider_alias || account.connector_identifier;
      const name = account.label || account.account_name;
      return name ? `${connector} · ${name}` : connector;
    },
    // The judge's own sentence beats a bare code like `goal_not_achieved`, and
    // it is shown for successes too — so it is NOT read from `error_message`.
    runOutcomeText(run: IScheduledRun) {
      if (run.outcome_reason) return run.outcome_reason;
      return this.runErrorText(run);
    },
    // A localized code beats server prose. The old order returned
    // `error_message` first, so an English sentence written next to
    // `billing_gate_failed` permanently shadowed that key's 18 translations.
    // Raw exception text still shows when the code has no translation.
    runErrorText(run: IScheduledRun) {
      const code = run.error_code;
      if (code && (this as any).$te(`chat.scheduledTasks.run.reason.${code}`)) {
        return this.errorCodeText(code);
      }
      if (run.error_message) return run.error_message;
      if (!code) return '';
      return this.errorCodeText(code);
    },
    errorCodeText(code: string) {
      const key = `chat.scheduledTasks.run.reason.${code}`;
      return (this as any).$te(key) ? (this.$t(key) as string) : code.replace(/_/g, ' ');
    },
    // Turn any backend schedule spec into a localized, human-readable phrase.
    humanizeSchedule(s: IScheduleSpec): string {
      const t = (k: string, p?: Record<string, unknown>) =>
        this.$t(`chat.scheduledTasks.humanize.${k}`, p ?? {}) as string;
      if (s.type === 'interval') {
        const sec = s.interval_seconds;
        if (sec % 86400 === 0) return t('everyNDays', { n: sec / 86400 });
        if (sec % 3600 === 0) return t('everyNHours', { n: sec / 3600 });
        return t('everyNMinutes', { n: Math.round(sec / 60) });
      }
      if (s.type === 'cron') {
        const [min, hour, dom, mon, dow] = s.cron.split(/\s+/);
        const isNum = (v: string) => /^\d+$/.test(v);
        if (dom === '*' && mon === '*' && dow === '*' && hour === '*' && isNum(min)) {
          return t('hourlyAtMinute', { n: Number(min) });
        }
        const time = isNum(hour) && isNum(min) ? `${hour.padStart(2, '0')}:${min.padStart(2, '0')}` : '';
        if (time && dom === '*' && mon === '*' && dow === '*') return t('dailyAt', { time });
        if (time && dom === '*' && mon === '*' && isNum(dow)) {
          return t('weeklyAt', { weekday: this.weekdays[Number(dow)] ?? dow, time });
        }
        return t('cronRaw', { cron: s.cron });
      }
      return t('once', { time: new Date(s.at * 1000).toLocaleString() });
    },
    scheduleLabel(s: IScheduleSpec) {
      return `${this.humanizeSchedule(s)} · ${timeZoneLabel(s.tz)}`;
    },
    effectiveJitter(schedule: IScheduleSpec, seconds: number) {
      return schedule.type === 'interval' ? Math.min(seconds, Math.floor(schedule.interval_seconds / 4)) : seconds;
    },
    jitterLabel(task: IScheduledTask) {
      const seconds = this.effectiveJitter(task.schedule, task.jitter_seconds ?? 60);
      return seconds > 0
        ? this.$t('chat.scheduledTasks.jitterValue', { seconds })
        : this.$t('chat.scheduledTasks.jitterDisabled');
    },
    showNextRun(task: IScheduledTask) {
      return task.execution !== 'local' && task.state === 'enabled';
    },
    nextRunLabel(task: IScheduledTask) {
      if (typeof task.next_run_at === 'number' && Number.isFinite(task.next_run_at)) {
        try {
          const locale = this.$i18n?.locale;
          const time = new Date(task.next_run_at * 1000).toLocaleString(
            typeof locale === 'string' ? locale : undefined,
            { timeZone: task.schedule.tz }
          );
          return this.$t('chat.scheduledTasks.nextRun', { time });
        } catch {
          /* Invalid legacy timestamps/timezones are unavailable, never estimated. */
        }
      }
      return this.$t('chat.scheduledTasks.nextRunUnavailable');
    },
    timeZoneLabel(timeZone: string) {
      return timeZoneLabel(timeZone);
    },
    formatTime(ts: number) {
      return new Date(ts * 1000).toLocaleString();
    }
  }
});
</script>

<style lang="scss" scoped>
.trigger-account-list {
  display: flex;
  flex-direction: column;
  max-height: 320px;
  overflow: auto;

  :deep(.el-checkbox__label) {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  :deep(.el-checkbox) {
    height: auto;
    min-height: 36px;
    margin-right: 0;
  }
}

.scheduled-tasks {
  height: 100%;
  overflow-y: auto;
  background-color: var(--el-bg-color-page) !important;
}
.task-next-run {
  margin-top: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.inner {
  max-width: 880px;
  margin: 0 auto;
  padding: 24px 20px 48px;
}
.inner-detail {
  max-width: 1240px;
}
.detail-navigation {
  margin-bottom: 16px;
}
.detail-card {
  border: 1px solid var(--app-border-subtle, var(--el-border-color-lighter));
  border-radius: 16px;
  box-shadow: none;
  :deep(.el-card__body) {
    padding: 24px;
  }
}
.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}
.detail-title {
  margin: 0;
  font-size: var(--adc-font-size-xl, 20px);
  font-weight: var(--adc-font-weight-semibold, 600);
  line-height: var(--adc-line-height-normal, 1.5);
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}
.detail-card .task-id {
  margin-top: 8px;
  font-family: inherit;
  font-size: var(--adc-font-size-sm, 14px);
  line-height: var(--adc-line-height-normal, 1.5);
  color: var(--el-text-color-secondary);
}
.detail-card .task-id-text {
  white-space: normal;
  overflow-wrap: anywhere;
}
.detail-card .detail-meta {
  margin: 16px 0 20px;
}
.detail-run-count {
  color: var(--el-text-color-secondary);
  font-size: var(--adc-font-size-xs, 12px);
  line-height: var(--adc-line-height-normal, 1.5);
}
.detail-section-label {
  margin-bottom: 8px;
  font-size: var(--adc-font-size-sm, 14px);
  font-weight: var(--adc-font-weight-medium, 500);
  line-height: var(--adc-line-height-normal, 1.5);
  color: var(--el-text-color-regular);
}
.detail-prompt {
  padding: 16px;
  border-radius: var(--adc-radius-small, 8px);
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-primary);
  font-size: var(--adc-font-size-sm, 14px);
  line-height: var(--adc-line-height-relaxed, 1.75);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.detail-runs {
  margin-top: 24px;
}
.detail-runs-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.detail-runs .run-item {
  padding: 16px;
  border-radius: 16px;
}
.detail-runs .run-preview {
  font-size: var(--adc-font-size-sm, 14px);
  line-height: var(--adc-line-height-normal, 1.5);
  color: var(--el-text-color-regular);
}
.detail-runs .run-error,
.detail-runs .run-outcome {
  font-size: var(--adc-font-size-xs, 12px);
  line-height: var(--adc-line-height-normal, 1.5);
}
.detail-runs .run-title,
.detail-runs .run-preview,
.detail-runs .run-error,
.detail-runs .run-outcome {
  white-space: normal;
  overflow: visible;
  text-overflow: clip;
  overflow-wrap: anywhere;
}
.section-title {
  margin: 0;
  font-size: var(--adc-font-size-sm, 14px);
  font-weight: var(--adc-font-weight-semibold, 600);
  line-height: var(--adc-line-height-normal, 1.5);
  color: var(--el-text-color-primary);
}
.header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}
.header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  max-width: 100%;
  margin-left: auto;
}
.task-search {
  width: 220px;
}
.task-view-control {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.task-view-select {
  width: 144px;
}
.title {
  font-size: 20px;
  font-weight: 700;
  margin: 0;
  color: var(--el-text-color-primary);
}
.header .icon {
  margin-right: 6px;
}
.tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--app-border-subtle, var(--el-border-color-lighter));
}
.tab {
  appearance: none;
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  padding: 8px 12px;
  margin-bottom: -1px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  transition:
    color 0.16s,
    border-color 0.16s;
}
.tab:hover {
  color: var(--el-text-color-primary);
}
.tab:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
  border-radius: 4px;
}
.tab.active {
  color: var(--el-color-primary);
  border-bottom-color: var(--el-color-primary);
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.run-task-tag,
.run-account-tag {
  flex-shrink: 0;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (max-width: 767px) {
  .inner {
    padding-top: 56px;
  }
  .detail-card :deep(.el-card__body) {
    padding: 20px 16px;
  }
  .detail-header {
    flex-direction: column;
    gap: 16px;
  }
  .detail-actions {
    flex-wrap: wrap;
  }
  .detail-prompt {
    padding: 16px;
  }
  .detail-runs .run-item {
    flex-wrap: wrap;
  }
  .detail-runs .run-body {
    flex-basis: 100%;
  }
  .detail-runs .run-action {
    width: 100%;
    justify-content: flex-end;
  }
}
.loading-block {
  padding: 12px 4px;
}
.task-list {
  display: flex;
  flex-direction: column;
}
.task-card {
  border-radius: 16px;
  border: none;
  cursor: pointer;
  :deep(.el-card__body) {
    padding: 16px 18px;
  }
}
.task-card-compact {
  :deep(.el-card__body) {
    padding: 12px 16px;
  }
  .task-top {
    align-items: center;
    margin-bottom: 7px;
  }
  .task-meta {
    margin-bottom: 0;
  }
}
.task-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 10px;
}
.task-heading {
  min-width: 0;
  flex: 1;
}
.task-title-row {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 7px;
}
.task-connector-icons {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.task-connector-icon {
  display: inline-flex;
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 5px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
}
.task-connector-icon img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.task-connector-more {
  font-size: 10px;
  color: var(--el-text-color-secondary);
}
.task-name {
  min-width: 0;
  font-weight: 600;
  font-size: 16px;
  line-height: 1.4;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.task-id {
  display: flex;
  align-items: center;
  margin-top: 3px;
  font-family: var(--el-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11px;
  line-height: 1.4;
  color: var(--el-text-color-placeholder);
}
.task-id-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.task-actions {
  display: flex;
  gap: 0;
  align-items: center;
  flex-shrink: 0;
}
/* Element Plus adds a 12px left margin between adjacent buttons; drop it so the
   row is driven purely by the flex gap above. */
.task-actions .el-button + .el-button {
  margin-left: 0;
}
.icon-action {
  padding: 6px 5px;
}
.task-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}
.task-card-compact .open-hint {
  margin-left: auto;
}

.meta-icon {
  font-size: 11px;
  opacity: 0.85;
}
.task-prompt {
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
  white-space: pre-line;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.task-last-output {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  margin-top: 10px;
  padding: 10px 12px;
  background: var(--el-fill-color-lighter);
  border-radius: 10px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.task-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 12px;
}
.run-count {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.footer-icon {
  font-size: 11px;
  opacity: 0.85;
}
.error-hint {
  color: var(--el-color-danger);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.open-hint {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--adc-font-size-xs, 12px);
  font-weight: var(--adc-font-weight-regular, 400);
  line-height: var(--adc-line-height-normal, 1.5);
  color: var(--el-color-primary);
  flex-shrink: 0;
}
@media (max-width: 600px) {
  .header {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .header-actions {
    width: 100%;
  }
  .task-search {
    width: 100%;
  }
  .task-top {
    flex-wrap: wrap;
  }
  .task-heading {
    flex-basis: 100%;
  }
  .task-card-compact .task-top {
    margin-bottom: 0;
  }
  .task-card-compact .task-meta {
    margin-top: 6px;
  }
  .task-actions {
    margin-left: auto;
  }
}
.template-empty {
  margin-top: 20px;
  padding: 64px 24px;
  text-align: center;
  border: 1px dashed var(--el-border-color);
  border-radius: 18px;
  background: var(--el-bg-color);
}
.template-empty h3 {
  margin: 0 0 10px;
  font-size: 20px;
}
.template-empty p {
  max-width: 520px;
  margin: 0 auto 22px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
.template-empty-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
}
.empty {
  padding: 60px 0;
}
.pager {
  display: flex;
  justify-content: center;
  margin-top: 20px;
}
.run-pager {
  margin-top: 8px;
}
.run-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.run-item {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 12px 14px;
  border: 1px solid var(--app-border-subtle, var(--el-border-color-lighter));
  border-radius: 14px;
  background: var(--app-bg-surface, var(--el-bg-color-overlay));
  transition:
    background 0.16s,
    border-color 0.16s;
}
.run-item.clickable {
  cursor: pointer;
}
.run-item.clickable:hover,
.run-item.clickable:focus-visible {
  background: var(--el-fill-color-lighter);
  border-color: var(--el-border-color);
  outline: none;
}
.run-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.run-line {
  display: flex;
  gap: 8px;
  align-items: center;
}
.run-title {
  min-width: 0;
  flex: 1;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.run-tag {
  flex-shrink: 0;
}
.run-preview {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.run-sub {
  display: flex;
  gap: 10px;
  align-items: center;
  min-width: 0;
  /* The runs tab adds a task tag to this row; on narrow screens let the
     time / error drop to a second line instead of squeezing to ellipsis. */
  flex-wrap: wrap;
}
.run-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.run-error,
.run-outcome {
  min-width: 0;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.run-action {
  display: flex;
  align-items: center;
  align-self: center;
  flex-shrink: 0;
}
.run-arrow {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  flex-shrink: 0;
}
.run-noconv {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}
.hint {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-top: 6px;
  line-height: 1.5;
  /* el-form-item content is flex-wrap; force the hint onto its own line
     instead of cramming beside a narrow number input. */
  flex-basis: 100%;
}
.jitter-hint {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-left: 8px;
}
.schedule-preview {
  flex-basis: 100%;
  width: fit-content;
  margin-top: 12px;
  padding: 7px 12px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  color: var(--el-text-color-regular);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.preview-icon {
  color: var(--el-color-primary);
}
.skill-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.skill-option-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.skill-option-missing {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
</style>

<style lang="scss">
/* Teleported edit dialog. */
.scheduled-task-dialog.el-dialog,
.scheduled-task-dialog .el-dialog {
  border-radius: 16px;
  overflow: hidden;
}
</style>
