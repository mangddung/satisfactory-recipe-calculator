// backend/calculator.py 의 calculate·aggregate_raw_resources·sum_power 를 옮긴 것.
// 한쪽을 고치면 다른 쪽도 고쳐야 함 — 결과가 다르면 HTML 빌드가 실패함 (scripts/build-html.mjs)
import type {
  Building, CalculationResult, ChainNode, Extractor, ExtractorSuggestion, GameConstants, Item, Recipe,
} from '../types'

export interface CalcData {
  items: Record<string, Item>
  recipes: Record<string, Recipe>
  buildings: Record<string, Building>
  extractors: Extractor[]
  constants: GameConstants
  defaultRecipes: Record<string, string> // itemId → recipeId
}

export interface CalcRequest {
  itemId: string
  targetRate: number
  recipeSelections: Record<string, string>
}

const RAW_ACQUISITIONS = ['miner', 'oil_extractor', 'water_extractor', 'resource_well']

// Python round 와 같게: 정확히 절반이면 짝수 쪽 (toFixed 는 항상 올림이라 단계가 많은 체인에서 합계가 어긋남)
function round(value: number, digits: number): number {
  const rounded = value.toFixed(digits)
  const oneMore = value.toFixed(digits + 1)
  const isTie = oneMore.endsWith('5') && Number.isInteger(value * 2 ** (digits + 1))
  return Number(isTie && Number(rounded.at(-1)) % 2 ? oneMore.slice(0, -1) : rounded)
}

function suggestExtractor(itemId: string, acquisition: string, targetRate: number, data: CalcData): ExtractorSuggestion | null {
  const ext = data.extractors
    .filter((e) =>
      (e.allowedResources?.length ? e.allowedResources.includes(itemId) : e.acquisitionType === acquisition) &&
      e.baseRatePerMin > 0,
    )
    .sort((a, b) => b.baseRatePerMin - a.baseRatePerMin)[0]
  if (!ext) return null
  return {
    extractorId: ext.id,
    displayName: ext.displayName,
    baseRatePerMin: ext.baseRatePerMin,
    powerConsumptionMW: ext.powerConsumption ?? 0,
    byPurity: Object.fromEntries(
      Object.entries(data.constants.purityMultipliers ?? {}).map(([purity, mult]) => {
        const ratePerNode = ext.baseRatePerMin * mult
        return [purity, { count: Math.ceil(targetRate / ratePerNode), ratePerNode: round(ratePerNode, 4) }]
      }),
    ),
  }
}

function buildNode(itemId: string, targetRate: number, selections: Record<string, string>, data: CalcData, visited: string[]): ChainNode {
  const acquisition = data.items[itemId]?.acquisition ?? ''
  const isRaw = RAW_ACQUISITIONS.includes(acquisition)
  const isLeaf = isRaw || visited.includes(itemId)
  const defaultRecipe = isLeaf ? undefined : data.recipes[data.defaultRecipes[itemId]]
  const recipe = isLeaf ? undefined : (data.recipes[selections[itemId]] ?? defaultRecipe)

  const node: ChainNode = {
    itemId,
    targetRate: round(targetRate, 4),
    recipe: recipe ?? null,
    defaultRecipeId: defaultRecipe?.id ?? null,
    buildingCount: 0,
    buildingCountCeil: 0,
    clockSpeed: 0,
    powerMW: 0,
    children: [],
    byproductOutputs: [],
    extractorSuggestion: isRaw ? suggestExtractor(itemId, acquisition, targetRate, data) : null,
  }
  if (!recipe) return node

  const duration = recipe.manufactoringDuration || 1
  const outAmount = recipe.products.find((p) => p.item === itemId)?.amount ?? 1
  const buildingCount = targetRate / ((outAmount / duration) * 60 || 1)
  const basePower = data.buildings[recipe.producedIn?.[0]]?.powerConsumption || 0

  node.buildingCount = round(buildingCount, 4)
  node.buildingCountCeil = Math.ceil(buildingCount)
  node.clockSpeed = round((buildingCount / node.buildingCountCeil) * 100, 2)
  node.powerMW = round(basePower * (node.clockSpeed / 100) ** 1.321928 * node.buildingCountCeil, 2)
  node.children = recipe.ingredients.map((ing) =>
    buildNode(ing.item, (ing.amount / duration) * 60 * buildingCount, selections, data, [...visited, itemId]),
  )
  node.byproductOutputs = recipe.byproducts.map((bp) => ({
    itemId: bp.item,
    rate: round((bp.amount / duration) * 60 * buildingCount, 4),
  }))
  return node
}

export function calculate({ itemId, targetRate, recipeSelections }: CalcRequest, data: CalcData): CalculationResult {
  const root = buildNode(itemId, targetRate, recipeSelections, data, [])
  const raw: Record<string, number> = {}
  let power = 0
  const collect = (node: ChainNode) => {
    if (!node.recipe) raw[node.itemId] = (raw[node.itemId] ?? 0) + node.targetRate
    power += node.powerMW
    node.children.forEach(collect)
  }
  collect(root)
  return {
    root,
    rawResources: Object.keys(raw).sort().map((id) => ({ itemId: id, rate: round(raw[id], 4) })),
    totalPowerMW: round(power, 2),
  }
}
