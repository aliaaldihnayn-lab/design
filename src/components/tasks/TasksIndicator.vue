<script setup lang="ts">
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { tv } from 'tailwind-variants'
import { computed, onScopeDispose, ref } from 'vue'

import { useI18n, useTaskMessages } from '@lawha/vue/i18n'

import { toast } from '@/app/shell/ui'
import { tasks, taskStepLabel, type Task } from '@/app/tasks'
import AppButton from '@/components/ui/button/AppButton.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppProgress from '@/components/ui/feedback/AppProgress.vue'
import { usePopoverUI } from '@/components/ui/overlay/popover'
import Tip from '@/components/ui/overlay/Tip.vue'
import tasksTheme from '@/theme/tasks'

const messages = useTaskMessages()
const { locale } = useI18n()
const styles = tv(tasksTheme)()
const popover = usePopoverUI({ content: styles.content() })
const open = ref(false)

const running = computed(() => tasks.tasks.filter((task) => task.status === 'running'))
const finished = computed(() => tasks.tasks.some((task) => task.status !== 'running'))
/** The running tasks' progress together, while every one of them can be measured. */
const overall = computed(() => {
  const list = running.value
  if (list.length === 0 || list.some((task) => task.fraction === null)) return null
  return list.reduce((sum, task) => sum + (task.fraction ?? 0), 0) / list.length
})

const percent = computed(() => new Intl.NumberFormat(locale.value, { style: 'percent' }))

function amount(task: Task) {
  return task.fraction === null ? {} : { value: Math.round(task.fraction * 100), max: 100 }
}

function statusText(task: Task): string {
  if (task.status === 'running') return taskStepLabel(messages.value, task.step)
  if (task.status === 'done') return task.summary ?? messages.value.statusDone
  if (task.status === 'failed') return messages.value.statusFailed
  return messages.value.statusCancelled
}

// Work that ends while the list is closed says so in a toast; the open list already shows it.
const stop = tasks.onSettled(({ task, status }) => {
  if (open.value) return
  if (status === 'done') toast.info(task.summary ?? messages.value.finished({ title: task.title }))
  else if (status === 'failed')
    toast.error(messages.value.failed({ title: task.title, error: task.error ?? '' }))
  else toast.info(messages.value.cancelled({ title: task.title }))
})
onScopeDispose(stop)
</script>

<template>
  <PopoverRoot v-if="tasks.tasks.length > 0" v-model:open="open">
    <Tip :label="messages.show" side="bottom">
      <PopoverTrigger
        data-test-id="tasks-indicator"
        :aria-label="messages.show"
        :class="styles.trigger()"
        :data-running="running.length > 0 || undefined"
      >
        <icon-lucide-loader-circle
          v-if="running.length > 0"
          :class="styles.spinner()"
          aria-hidden="true"
        />
        <icon-lucide-list-checks v-else :class="styles.triggerIcon()" aria-hidden="true" />
        <span v-if="running.length > 0" role="status">
          {{ messages.running({ count: running.length }) }}
        </span>
        <span v-else>{{ messages.title }}</span>
        <AppProgress
          v-if="running.length > 0"
          :amount="overall === null ? {} : { value: Math.round(overall * 100), max: 100 }"
          :aria-label="messages.title"
          :class="styles.triggerBar()"
        />
      </PopoverTrigger>
    </Tip>
    <PopoverPortal>
      <PopoverContent
        data-test-id="tasks-popover"
        :class="popover.content"
        side="bottom"
        align="end"
        :side-offset="4"
        :collision-padding="8"
      >
        <div :class="styles.header()">
          <span>{{ messages.title }}</span>
        </div>
        <ul :class="styles.list()" :aria-label="messages.title">
          <li
            v-for="task in tasks.tasks"
            :key="task.id"
            data-test-id="task-item"
            :data-status="task.status"
            :class="styles.item()"
          >
            <icon-lucide-loader-circle
              v-if="task.status === 'running'"
              :class="styles.spinner()"
              aria-hidden="true"
            />
            <icon-lucide-circle-check
              v-else-if="task.status === 'done'"
              :class="styles.statusDone()"
              aria-hidden="true"
            />
            <icon-lucide-circle-alert
              v-else-if="task.status === 'failed'"
              :class="styles.statusFailed()"
              aria-hidden="true"
            />
            <icon-lucide-circle-slash v-else :class="styles.statusCancelled()" aria-hidden="true" />
            <div :class="styles.itemBody()">
              <span :class="styles.itemTitle()">{{ task.title }}</span>
              <AppProgress
                v-if="task.status === 'running'"
                :amount="amount(task)"
                :aria-label="task.title"
              />
              <div :class="styles.itemMeta()">
                <span data-test-id="task-step" :class="styles.itemDetail()">{{
                  statusText(task)
                }}</span>
                <span v-if="task.status === 'running' && task.fraction !== null" dir="auto">{{
                  percent.format(task.fraction)
                }}</span>
              </div>
              <p v-if="task.status === 'failed' && task.error" :class="styles.itemError()">
                {{ task.error }}
              </p>
            </div>
            <IconButton
              v-if="task.status === 'running' && task.cancellable"
              data-test-id="task-cancel"
              :label="messages.cancelTask({ title: task.title })"
              @click="tasks.cancel(task.id)"
            >
              <icon-lucide-x class="size-3" />
            </IconButton>
            <IconButton
              v-else-if="task.status !== 'running'"
              :label="messages.dismiss({ title: task.title })"
              @click="tasks.dismiss(task.id)"
            >
              <icon-lucide-x class="size-3" />
            </IconButton>
          </li>
        </ul>
        <div v-if="finished" :class="styles.footer()">
          <AppButton variant="ghost" size="xs" @click="tasks.clearFinished()">
            {{ messages.clearFinished }}
          </AppButton>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
