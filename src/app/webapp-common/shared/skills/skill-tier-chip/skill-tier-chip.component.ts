import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import {SKILL_TIER_LABEL, SkillTier} from '@common/shared/skills/skill.model';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';

const TIER_TOOLTIP: Record<SkillTier, string> = {
  platform: 'Managed by the platform admin. Content and metadata are hub-owned; this skill leaves the tenant only by un-assignment.',
  tenant: 'Uploaded into this tenant. Re-upload to update it, delete to remove it.'
};

/** Source label for a skill row — the "platform vs tenant-uploaded" indicator from DAG-20102 AC3. */
@Component({
  selector: 'sm-skill-tier-chip',
  templateUrl: './skill-tier-chip.component.html',
  styleUrls: ['./skill-tier-chip.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TooltipDirective]
})
export class SkillTierChipComponent {
  tier = input.required<SkillTier>();

  protected readonly label = computed(() => SKILL_TIER_LABEL[this.tier()]);
  protected readonly tooltip = computed(() => TIER_TOOLTIP[this.tier()]);
}
