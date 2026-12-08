<script setup lang="ts">
import { computed } from 'vue'

import { getNodeEditCapability } from '@lawha/core'
import { useEditorCommands } from '@lawha/vue/editor/commands'
import { useSelectionState } from '@lawha/vue/editor/selection-state'
import { useI18n } from '@lawha/vue/i18n'
import { useSceneComputed } from '@lawha/vue/internal/scene-computed'
import { vTestId } from '@lawha/vue/testing'

import { useEditorStore } from '@/app/editor/active-store'
import { describePanelSelection, takesPathEffects } from '@/app/editor/properties-panel/selection'
import {
  panelSections,
  PANEL_SECTION_TABS,
  type PanelSection,
  type SectionTab
} from '@/app/editor/properties-panel/tabs'
import { openVariablesDialog } from '@/app/editor/tokens/dialog'
import { openLibraryReview, useLibraryService } from '@/app/libraries'
import ConnectorSection from '@/components/figjam/connector/ConnectorSection.vue'
import ShapeWithTextSection from '@/components/figjam/shape-with-text/ShapeWithTextSection.vue'
import StickySection from '@/components/figjam/sticky/StickySection.vue'
import { COMPONENT_TYPES, sceneNodeIcon } from '@/components/icons'
import IconButton from '@/components/ui/button/IconButton.vue'
import Tip from '@/components/ui/overlay/Tip.vue'
import PanelHeader from '@/components/ui/panel/PanelHeader.vue'

import AdaptSection from './properties/AdaptSection.vue'
import AppearanceSection from './properties/AppearanceSection.vue'
import BehaviourPanel from './properties/component-properties/behaviour/BehaviourPanel.vue'
import ComponentPropertiesSection from './properties/component-properties/ComponentPropertiesSection.vue'
import ComponentPropertyListSection from './properties/component-properties/ComponentPropertyListSection.vue'
import InstanceUpdateAction from './properties/component-properties/instance-update/InstanceUpdateAction.vue'
import PropertyBindButton from './properties/component-properties/PropertyBindButton.vue'
import PropertyBoundField from './properties/component-properties/PropertyBoundField.vue'
import SlotAuthoringSection from './properties/component-properties/slot/SlotAuthoringSection.vue'
import { usePropertyBinding } from './properties/component-properties/usePropertyBinding'
import VariantAuthoringSection from './properties/component-properties/variant/VariantAuthoringSection.vue'
import ConstraintsSection from './properties/constraints/ConstraintsSection.vue'
import DesignSystemSection from './properties/DesignSystemSection.vue'
import DocumentSection from './properties/DocumentSection.vue'
import EffectsSection from './properties/EffectsSection.vue'
import ExportSection from './properties/ExportSection.vue'
import FillSection from './properties/FillSection.vue'
import FramePresetSelect from './properties/frame-presets/FramePresetSelect.vue'
import FramePresetsSection from './properties/frame-presets/FramePresetsSection.vue'
import IconSection from './properties/IconSection.vue'
import LayerTypeMenu from './properties/LayerTypeMenu.vue'
import LayoutGridSection from './properties/layout/guides/LayoutGridSection.vue'
import LayoutSection from './properties/layout/LayoutSection.vue'
import MaskSection from './properties/MaskSection.vue'
import PageSection from './properties/PageSection.vue'
import PanelSectionFrame from './properties/panel/PanelSectionFrame.vue'
import RetainedPanel from './properties/panel/RetainedPanel.vue'
import { provideSectionReorder } from './properties/panel/sectionReorder'
import PathEffectsSection from './properties/paths/PathEffectsSection.vue'
import PositionSection from './properties/PositionSection.vue'
import PrototypeSection from './properties/prototype/PrototypeSection.vue'
import SelectionColorsSection from './properties/selection/SelectionColorsSection.vue'
import SelectionLayoutSection from './properties/selection/SelectionLayoutSection.vue'
import SelectionActionsControl from './properties/SelectionActionsControl.vue'
import StatusesSection from './properties/status/StatusesSection.vue'
import StatusSection from './properties/status/StatusSection.vue'
import StrokeSection from './properties/stroke/StrokeSection.vue'
import TextContentControl from './properties/text-content/TextContentControl.vue'
import TextContentSection from './properties/text-content/TextContentSection.vue'
import TypographySection from './properties/TypographySection.vue'
import VariablesSection from './properties/VariablesSection.vue'

/** The tab this panel draws; without one it draws every section, as the mobile drawer does. */
const { tab } = defineProps<{ tab?: SectionTab }>()

const store = useEditorStore()
const libraryService = useLibraryService()
const activeTool = computed(() => store.state.activeTool)
const { selectedNode: node, selectedCount: multiCount } = useSelectionState()
const swapBinding = usePropertyBinding('INSTANCE_SWAP')
const swapLinked = computed(() => !!swapBinding.definition.value)
const showBooleanOperations = computed(() => multiCount.value >= 2)
const { getCommand } = useEditorCommands()
const goToMainComponent = getCommand('selection.goToMainComponent')
const detachInstance = getCommand('selection.detachInstance')
const isComponentType = computed(() => {
  const type = node.value?.type
  return type ? COMPONENT_TYPES.has(type) : false
})
// A library's components are edited in the library, so Add variant has nothing to change here.
const canAddVariant = computed(
  () => !!node.value && getNodeEditCapability(store.graph, node.value.id).editable
)
const selectedIcon = computed(() => (node.value ? sceneNodeIcon(node.value) : undefined))
function openSelectedInstanceReview() {
  const instance = node.value
  if (instance?.type !== 'INSTANCE' || !instance.componentId) return
  const component = store.graph.getNode(instance.componentId)
  const identity = component?.librarySource?.identity
  if (!identity) return
  openLibraryReview({
    libraryId: identity.libraryId,
    assetKey: identity.assetKey,
    instanceIds: [instance.id],
    initialInstanceId: instance.id
  })
}
const pathEffectIds = useSceneComputed(() => {
  const nodes = store.getSelectedNodes()
  return nodes.length > 0 && nodes.every(takesPathEffects)
    ? nodes.map((selected) => selected.id)
    : []
})
const { panels } = useI18n()

const sections = useSceneComputed(() => {
  const all = panelSections(
    describePanelSelection(store.graph, store.getSelectedNodes(), activeTool.value === 'FRAME')
  )
  return new Set(tab ? all.filter((id) => PANEL_SECTION_TABS[id] === tab) : all)
})
const has = (id: PanelSection) => sections.value.has(id)
const reorder = provideSectionReorder(
  () => tab,
  () => sections.value
)
/** Whether the tab has anything of the selection's own to draw, beside the Frame tool's presets. */
const showsSelection = computed(() => [...sections.value].some((id) => id !== 'framePresets'))
/** Design keeps the panel's original test ids; other tabs name theirs after the tab. */
const testId = (mode: 'single' | 'multi' | 'empty') => `${tab ?? 'design'}-panel-${mode}`
</script>

<template>
  <!-- Frame tool presets replace the layer's Design sections, matching Figma. -->
  <div
    v-if="has('framePresets')"
    data-panel-section="framePresets"
    class="scrollbar-thin flex flex-1 flex-col overflow-x-hidden overflow-y-auto pb-4"
  >
    <FramePresetsSection />
  </div>

  <!-- Multi-select summary; each section's holder names it for the tab that draws it. -->
  <div
    v-else-if="multiCount > 1 && showsSelection"
    v-test-id="testId('multi')"
    class="scrollbar-thin flex flex-1 flex-col overflow-x-hidden overflow-y-auto pb-4"
  >
    <PanelSectionFrame v-if="has('header')" section="header" scope="multi">
      <PanelHeader>
        <template #icon>
          <icon-lucide-layers-3 class="size-3.5" aria-hidden="true" />
        </template>
        <span role="heading" aria-level="2">
          {{ panels.selectedCount({ count: String(multiCount) }) }}
        </span>
        <template #actions>
          <SelectionActionsControl :show-boolean-operations="showBooleanOperations" />
        </template>
      </PanelHeader>
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('status')" section="status" scope="multi">
      <StatusSection />
    </PanelSectionFrame>
    <PanelSectionFrame
      v-if="has('componentProperties')"
      section="componentProperties"
      scope="multi"
    >
      <ComponentPropertiesSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('position')" section="position" scope="multi">
      <PositionSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('constraints')" section="constraints" scope="multi">
      <ConstraintsSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('selectionLayout')" section="selectionLayout" scope="multi">
      <SelectionLayoutSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('appearance')" section="appearance" scope="multi">
      <AppearanceSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('typography')" section="typography" scope="multi">
      <TypographySection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('fill')" section="fill" scope="multi">
      <FillSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('stroke')" section="stroke" scope="multi">
      <StrokeSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('effects')" section="effects" scope="multi">
      <EffectsSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('selectionColors')" section="selectionColors" scope="multi">
      <SelectionColorsSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('layoutGuides')" section="layoutGuides" scope="multi">
      <LayoutGridSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('pathEffects')" section="pathEffects" scope="multi">
      <PathEffectsSection :node-ids="pathEffectIds" />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('export')" section="export" scope="multi">
      <ExportSection />
    </PanelSectionFrame>
  </div>

  <!-- Single selection: retain one paused subtree while frame presets are shown. -->
  <RetainedPanel :active="!has('framePresets') && multiCount === 1 && !!node && showsSelection">
    <div
      v-if="node"
      v-test-id="testId('single')"
      class="scrollbar-thin flex flex-1 flex-col overflow-x-hidden overflow-y-auto pb-4"
    >
      <PanelSectionFrame v-if="has('header')" section="header" scope="single">
        <PanelHeader :component="isComponentType">
          <template #icon>
            <LayerTypeMenu
              v-if="node.type === 'FRAME' || node.type === 'GROUP' || node.type === 'SECTION'"
              :node="node"
              :icon="selectedIcon"
            />
            <Tip v-else :label="node.type">
              <span role="img" :aria-label="node.type" class="contents">
                <component :is="selectedIcon" class="size-3.5" />
              </span>
            </Tip>
          </template>
          <span role="heading" aria-level="2" class="min-w-0">
            <!-- A swap linked to a property shows the property in place of the layer, as Figma does. -->
            <PropertyBoundField v-if="swapLinked" field="INSTANCE_SWAP" compact />
            <template v-else>{{ node.name }}</template>
          </span>
          <template #actions>
            <IconButton
              v-if="node.type === 'COMPONENT' || node.type === 'COMPONENT_SET'"
              :label="panels.addVariant"
              data-test-id="add-variant"
              :disabled="!canAddVariant"
              @click="store.addVariant(node.id)"
            >
              <icon-lucide-diamond-plus class="size-3.5" />
            </IconButton>
            <PropertyBindButton v-if="node.type === 'INSTANCE'" field="INSTANCE_SWAP" />
            <TextContentControl v-if="node.type === 'TEXT'" :node-id="node.id" :text="node.text" />
            <InstanceUpdateAction
              v-if="node.type === 'INSTANCE'"
              :node="node"
              :editor="store"
              :service="libraryService"
              @review="openSelectedInstanceReview"
            />
            <SelectionActionsControl />
            <template v-if="node.type === 'INSTANCE'">
              <IconButton
                :label="goToMainComponent.label"
                data-test-id="instance-go-to-main"
                @click="goToMainComponent.run()"
              >
                <icon-lucide-crosshair class="size-3.5" />
              </IconButton>
              <IconButton
                :label="detachInstance.label"
                data-test-id="instance-detach"
                @click="detachInstance.run()"
              >
                <icon-lucide-unlink class="size-3.5" />
              </IconButton>
            </template>
          </template>
        </PanelHeader>
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('textContent')" section="textContent" scope="single">
        <TextContentSection :node-id="node.id" />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('status')" section="status" scope="single">
        <StatusSection />
      </PanelSectionFrame>
      <PanelSectionFrame
        v-if="has('componentProperties')"
        section="componentProperties"
        scope="single"
      >
        <ComponentPropertiesSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('variantAuthoring')" section="variantAuthoring" scope="single">
        <VariantAuthoringSection />
      </PanelSectionFrame>
      <PanelSectionFrame
        v-if="has('componentPropertyList')"
        section="componentPropertyList"
        scope="single"
      >
        <ComponentPropertyListSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('slotAuthoring')" section="slotAuthoring" scope="single">
        <SlotAuthoringSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('behaviours')" section="behaviours" scope="single">
        <BehaviourPanel />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('framePreset')" section="framePreset" scope="single">
        <FramePresetSelect />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('icon')" section="icon" scope="single">
        <IconSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('sticky')" section="sticky" scope="single">
        <StickySection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('shapeWithText')" section="shapeWithText" scope="single">
        <ShapeWithTextSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('connector')" section="connector" scope="single">
        <ConnectorSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('position')" section="position" scope="single">
        <PositionSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('constraints')" section="constraints" scope="single">
        <ConstraintsSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('layout')" section="layout" scope="single">
        <LayoutSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('appearance')" section="appearance" scope="single">
        <AppearanceSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('mask')" section="mask" scope="single">
        <MaskSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('typography')" section="typography" scope="single">
        <TypographySection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('fill')" section="fill" scope="single">
        <FillSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('stroke')" section="stroke" scope="single">
        <StrokeSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('effects')" section="effects" scope="single">
        <EffectsSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('selectionColors')" section="selectionColors" scope="single">
        <SelectionColorsSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('layoutGuides')" section="layoutGuides" scope="single">
        <LayoutGridSection />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('pathEffects')" section="pathEffects" scope="single">
        <PathEffectsSection :node-ids="pathEffectIds" />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('adapt')" section="adapt" scope="single">
        <AdaptSection :node-id="node.id" />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('prototype')" section="prototype" scope="single">
        <PrototypeSection :node-id="node.id" />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('designSystem')" section="designSystem" scope="single">
        <DesignSystemSection scope="selection" />
      </PanelSectionFrame>
      <PanelSectionFrame v-if="has('export')" section="export" scope="single">
        <ExportSection />
      </PanelSectionFrame>
    </div>
  </RetainedPanel>

  <div
    v-if="!has('framePresets') && multiCount <= 1 && !node && showsSelection"
    v-test-id="testId('empty')"
    class="scrollbar-thin flex flex-1 flex-col overflow-x-hidden overflow-y-auto pb-4"
  >
    <PanelSectionFrame v-if="has('page')" section="page" scope="empty">
      <PageSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('variables')" section="variables" scope="empty">
      <VariablesSection @open-dialog="openVariablesDialog(store)" />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('statuses')" section="statuses" scope="empty">
      <StatusesSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('document')" section="document" scope="empty">
      <DocumentSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('prototype')" section="prototype" scope="empty">
      <PrototypeSection />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('designSystem')" section="designSystem" scope="empty">
      <DesignSystemSection scope="page" />
    </PanelSectionFrame>
    <PanelSectionFrame v-if="has('export')" section="export" scope="empty">
      <ExportSection />
    </PanelSectionFrame>
  </div>
  <span v-if="tab" aria-live="polite" class="sr-only">{{ reorder.announcement.value }}</span>
</template>
