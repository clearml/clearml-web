import {Component, inject} from '@angular/core';
import {selectServerVersions} from '@common/core/reducers/users-reducer';
import {Store} from '@ngrx/store';
import version from '../../../../version.json';
import {getApiVersion} from '@common/core/actions/users.actions';

/**
 * The WebApp / Server / API version line. Shown in the Settings footer (admins) and in
 * My Setup's footer, which every role reaches (DAG-20887) - server.info is open to all roles.
 */
@Component({
  selector: 'sm-version-info',
  templateUrl: './version-info.component.html',
  styleUrls: ['./version-info.component.scss']
})
export class VersionInfoComponent {
  private store = inject(Store);
  public serverVersions = this.store.selectSignal(selectServerVersions);
  public version = version;

  constructor() {
    this.store.dispatch(getApiVersion());
  }
}
