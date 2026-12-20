import {Component} from '@angular/core';
import {
  AdminFooterActionsComponent
} from '~/features/settings/containers/admin/admin-footer-actions/admin-footer-actions.component';
import {VersionInfoComponent} from '@common/settings/version-info/version-info.component';

@Component({
  selector: 'sm-admin-footer',
  templateUrl: './admin-footer.component.html',
  styleUrls: ['./admin-footer.component.scss'],
  imports: [
    AdminFooterActionsComponent,
    VersionInfoComponent
  ]
})
export class AdminFooterComponent {
}
