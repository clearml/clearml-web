import {inject, Injectable} from '@angular/core';
import {Store} from '@ngrx/store';
import {FeaturesEnum} from '~/business-logic/model/users/featuresEnum';
import {selectFeatures} from '~/core/reducers/users.reducer';
import {ConfigurationService} from '@common/shared/services/configuration.service';
import {selectViewAsRole} from '@common/core/reducers/view.reducer';


@Injectable({
  providedIn: 'root'
})
export class FeaturePermissionService {
  private store = inject(Store);
  private configService = inject(ConfigurationService);
  private allowedFeatures = this.store.selectSignal(selectFeatures);
  private viewAsRole = this.store.selectSignal(selectViewAsRole);

  hasFeature(feature?: FeaturesEnum | FeaturesEnum[] | string): boolean {
    if (!feature) {
      return true;
    }
    const features = Array.isArray(feature) ? feature : [feature];

    // Open edition does not gate by feature list (selectFeatures resolves to null) — when there
    // is no allow-list every feature is permitted.
    const allowedFeatures = this.allowedFeatures();
    if (allowedFeatures && !features.every(f => allowedFeatures.includes(f as FeaturesEnum))) {
      return false;
    }

    // KliqueView: when a role is being simulated, intersect with that role's permitted features.
    // Disabled in the open edition (config.KliqueView is undefined), so this is a no-op here.
    const config = this.configService.configuration();
    if (config.KliqueView) {
      const role = this.viewAsRole();
      if (role) {
        const roleFeatures = config.KliqueFeaturesPerRole?.[role] ?? [];
        return features.every(f => roleFeatures.includes(f as FeaturesEnum));
      }
    }

    return true;
  }
}
