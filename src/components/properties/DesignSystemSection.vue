<script setup lang="ts">
import { ref } from 'vue'

import { ALL_TOOLS } from '@lawha/core/tools'
import { useDesignSystemMessages, useTaskMessages } from '@lawha/vue/i18n'

import { runEditorTool } from '@/app/ai/tools/runner'
import { makeFigmaFromStore } from '@/app/automation/bridge/figma-factory'
import { useEditorStore } from '@/app/editor/active-store'
import { toast } from '@/app/shell/ui'
import { taskPart, tasks } from '@/app/tasks'
import AppButton from '@/components/ui/button/AppButton.vue'
import Tip from '@/components/ui/overlay/Tip.vue'
import PanelSection from '@/components/ui/panel/PanelSection.vue'

/** `page` builds from the whole page; `selection` from the selected layers only. */
const { scope } = defineProps<{ scope: 'page' | 'selection' }>()

const store = useEditorStore()
const t = useDesignSystemMessages()
const taskMessages = useTaskMessages()
const busy = ref(false)

interface BuildReport {
  variables: { created: number; updated: number }
  bound: number
  inconsistencies: unknown[]
  textStyles?: { styles: unknown[] } | null
  components?: unknown[]
}

function isReport(value: unknown): value is BuildReport {
  return !!value && typeof value === 'object' && 'variables' in value && 'bound' in value
}

/** Adds the starter component sets to the current page, on demand. */
async function addComponents() {
  if (busy.value) return
  const def = ALL_TOOLS.find((tool) => tool.name === 'create_component_sets')
  if (!def) return
  busy.value = true
  try {
    const result = await runEditorTool({
      store,
      figma: makeFigmaFromStore(store),
      def,
      args: {},
      source: t.value.section
    })
    if (result && typeof result === 'object' && 'error' in result)
      throw new Error(String(result.error))
    const count =
      result &&
      typeof result === 'object' &&
      'components' in result &&
      Array.isArray(result.components)
        ? result.components.length
        : 0
    toast.info(t.value.componentsDone({ count }))
  } catch (error) {
    toast.error(t.value.failed({ error: error instanceof Error ? error.message : String(error) }))
  } finally {
    busy.value = false
  }
}

/** The kit's share of the build's progress: drawing it takes about as long as the rest. */
const KIT_SHARE = 0.5

function toolNamed(name: string) {
  const def = ALL_TOOLS.find((tool) => tool.name === name)
  if (!def) throw new Error(`Missing tool ${name}`)
  return def
}

/**
 * Builds the design system as a task the person can watch, cancel, and keep working through:
 * the tokens and the interactive kit drawn in them are one edit, undone as one step, and taken
 * back if the build stops.
 */
async function build() {
  if (busy.value) return
  busy.value = true
  const figma = makeFigmaFromStore(store)
  const edit = store.beginBackgroundEdit({ label: t.value.section })
  try {
    const result = await tasks.run(
      { title: taskMessages.value.buildDesignSystem },
      async (task) => {
        const report = await runEditorTool({
          store,
          figma,
          def: toolNamed('build_design_system'),
          args: { scope },
          source: t.value.section,
          task: taskPart(task, 0, 1 - KIT_SHARE),
          edit
        })
        if (report && typeof report === 'object' && 'error' in report)
          throw new Error(String(report.error))
        if (!isReport(report)) throw new Error(String(report))
        await runEditorTool({
          store,
          figma,
          def: toolNamed('build_interactive_kit'),
          args: {},
          source: t.value.section,
          task: taskPart(task, 1 - KIT_SHARE, 1),
          edit
        })
        task.signal.throwIfAborted()
        edit.commit()
        return report
      },
      (report) =>
        t.value.done({
          tokens: report.variables.created + report.variables.updated,
          bound: report.bound
        })
    )
    if (!result) {
      edit.rollback()
      return
    }
    toast.info(
      t.value.extras({
        styles: result.textStyles?.styles.length ?? 0,
        components: result.components?.length ?? 0
      })
    )
    if (result.inconsistencies.length > 0)
      toast.warning(t.value.duplicates({ count: result.inconsistencies.length }))
  } catch {
    // The task records the failure and the Tasks indicator announces it.
    edit.rollback()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <PanelSection :label="t.section" data-test-id="design-system-section">
    <Tip :label="t.buildHint">
      <!-- Wraps the scope under the action where a language's words do not fit on one line. -->
      <AppButton
        variant="outline"
        class="h-auto min-h-7 w-full flex-wrap justify-start gap-y-0 py-1"
        data-test-id="design-system-build"
        :disabled="busy"
        @click="build"
      >
        <icon-lucide-swatch-book class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="text-start whitespace-normal">{{ t.build }}</span>
        <span class="ms-auto text-muted">
          {{ scope === 'page' ? t.buildPage : t.buildSelection }}
        </span>
      </AppButton>
    </Tip>
    <Tip :label="t.componentsHint">
      <AppButton
        variant="outline"
        class="mt-1 h-auto min-h-7 w-full justify-start py-1"
        :disabled="busy"
        @click="addComponents"
      >
        <icon-lucide-component class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="text-start whitespace-normal">{{ t.components }}</span>
      </AppButton>
    </Tip>
  </PanelSection>
</template>
