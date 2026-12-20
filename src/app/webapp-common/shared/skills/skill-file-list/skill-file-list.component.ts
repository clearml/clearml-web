import {ChangeDetectionStrategy, Component, input} from '@angular/core';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {ShowTooltipIfEllipsisDirective} from '@common/shared/ui-components/indicators/tooltip/show-tooltip-if-ellipsis.directive';

/**
 * Lists the auxiliary files a skill package ships alongside its SKILL.md.
 *
 * A skill's document and its files are one atomic, versioned unit, but only the paths
 * travel in catalog responses — the contents are in the download archive. So this is a
 * table of contents: it tells you what installing the skill puts on disk, and there is
 * deliberately nothing to click.
 */
@Component({
  selector: 'sm-skill-file-list',
  templateUrl: './skill-file-list.component.html',
  styleUrls: ['./skill-file-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TooltipDirective, ShowTooltipIfEllipsisDirective]
})
export class SkillFileListComponent {
  filePaths = input<string[]>([]);
  /** The skill's name — the archive root the paths are relative to. */
  skillName = input<string>('');
}
