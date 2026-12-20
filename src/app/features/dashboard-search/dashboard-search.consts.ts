import {TaskStatusEnum} from '~/business-logic/model/tasks/taskStatusEnum';
import {TaskTypeEnum} from '~/business-logic/model/tasks/taskTypeEnum';
import {FeaturesEnum} from '~/business-logic/model/users/featuresEnum';
import {EXPERIMENTS_TYPE_LABELS} from '~/shared/constants/non-common-consts';
import {DATASETS_STATUS_LABEL} from '~/features/experiments/shared/experiments.const';
import {Params} from '@angular/router';
import {convertFiltersToRecord, decodeFilter, encodeFilters} from '@common/shared/utils/tableParamEncode';


export type ActiveSearchLink = 'projects' | 'experiments' | 'models' | 'pipelines' | 'datasets' | 'modelEndpoints' | 'endpoints' | 'gatewayEndpoints';

export const activeSearchLink = {
  projects: 'projects' as ActiveSearchLink,
  experiments: 'tasks' as ActiveSearchLink,
  models: 'models' as ActiveSearchLink,
  pipelines: 'pipelines' as ActiveSearchLink,
  pipelineRuns: 'pipelineRuns' as ActiveSearchLink,
  datasets: 'datasets' as ActiveSearchLink,
  openDatasetVersions: 'openDatasetVersions' as ActiveSearchLink,
  reports: 'reports' as ActiveSearchLink,
  modelEndpoints: 'modelEndpoints' as ActiveSearchLink,
  loadingEndpoints: 'loadingEndpoints' as ActiveSearchLink,
  endpoints: 'endpoints' as ActiveSearchLink,
  gatewayEndpoints: 'gatewayEndpoints' as ActiveSearchLink,
};

export const SearchTabsWithTable = [activeSearchLink.models, activeSearchLink.experiments];

export const TaskStatusOptions = Object.values(TaskStatusEnum).filter(key=> !['unknown', 'publishing','closed'].includes(key));
export const TaskTypeOptions = Object.values(TaskTypeEnum).filter(key=> !['dataset_import', 'annotation','annotation_manual'].includes(key));

export interface SearchPageConfig {
  name: ActiveSearchLink;
  title?: string;
  viewAllResults: boolean;
  loadMore?: boolean;
  viewAllResultsLink?: string
}

export const activeLinksList = [
  {
    label: 'PROJECTS',
    showUserFilter: true,
    name: activeSearchLink.projects,
    statusOptions: [],
    relevantSearchItems:{
      [activeSearchLink.projects]:{name: activeSearchLink.projects, viewAllResults: true, viewAllResultsLink: 'projects',  title: 'Projects'}}
  },
  {
    label: 'DATASETS',
    showUserFilter: true,
    name: activeSearchLink.datasets,
    statusOptions:  TaskStatusOptions,
    statusOptionsLabels: {...EXPERIMENTS_TYPE_LABELS,...DATASETS_STATUS_LABEL},
    relevantSearchItems:{
      [activeSearchLink.datasets]:{name: activeSearchLink.datasets, viewAllResults: true, viewAllResultsLink: 'datasets', title: 'Datasets'},
      [activeSearchLink.openDatasetVersions]:{name: activeSearchLink.openDatasetVersions, viewAllResults: false, title: 'Dataset Versions'},
    }
  },
  {
    label: 'TASKS',
    showUserFilter: true,
    statusOptions:  TaskStatusOptions,
    statusOptionsLabels: EXPERIMENTS_TYPE_LABELS,
    typeOptions: TaskTypeOptions,
    name: activeSearchLink.experiments,
    relevantSearchItems:{
      [activeSearchLink.experiments]:{name: activeSearchLink.experiments, viewAllResults: true, viewAllResultsLink: 'projects/*/tasks', title: 'Tasks'},
    }
  },
  {
    label: 'MODELS',
    showUserFilter: true,
    statusOptions: ['created', 'published'],
    statusOptionsLabels: EXPERIMENTS_TYPE_LABELS,
    name: activeSearchLink.models,
    relevantSearchItems:{
      [activeSearchLink.models]:{name: activeSearchLink.models, viewAllResults: true, viewAllResultsLink: 'projects/*/models/', title: 'Models'},
    }
  },
  {
    label: 'PIPELINES',
    showUserFilter: true,
    name: activeSearchLink.pipelines,
    statusOptions: TaskStatusOptions,
    statusOptionsLabels: EXPERIMENTS_TYPE_LABELS,
    relevantSearchItems:{
      'pipelines':{name: 'pipelines', viewAllResults: true, title: 'Pipelines', viewAllResultsLink: 'pipelines/'},
      'pipelineRuns':{name: 'pipelineRuns', viewAllResults: false, loadMore: true, title: 'Pipeline runs'},
    }
  },
  {
    label: 'REPORTS',
    showUserFilter: true,
    name: activeSearchLink.reports,
    statusOptions: ['created', 'published'],
    statusOptionsLabels: {created: 'Draft',  published: 'Published'},
    relevantSearchItems:{
      [activeSearchLink.reports]:{name: activeSearchLink.reports, viewAllResults: true, viewAllResultsLink: 'reports/', title: 'Reports'},
    }
  },
  {
    label: 'ENDPOINTS',
    showUserFilter: true,
    name: activeSearchLink.endpoints,
    statusOptions: [],
    relevantSearchItems: {
      [activeSearchLink.modelEndpoints]:{name: activeSearchLink.modelEndpoints, viewAllResults: true, viewAllResultsLink: 'endpoints/active', title: 'Active endpoints'},
      [activeSearchLink.loadingEndpoints]:{name: activeSearchLink.loadingEndpoints, viewAllResults: true, viewAllResultsLink: 'endpoints/active', title: 'Loading endpoints'},
    }
  },
] as {label: string; name: string; feature?: FeaturesEnum, showUserFilter?: boolean, showTagsFilter?: boolean, showCategoryFilter?: boolean, typeOptions: string[],statusOptions?: string[], statusOptionsLabels?:  Record<string,string> , relevantSearchItems: Record<string, SearchPageConfig>}[];

export const convertToViewAllFilter = (qParams: Params, activeLink: ActiveSearchLink, userId: string): Params => {
  let filters = decodeFilter(qParams.gsfilter || '');
  if (activeLink === activeSearchLink.models) {
    filters = filters.map(filter =>
      filter.col === 'status' ? {
          col: 'ready',
          value: filter.value.map((status: string) => String(status !== 'created')),
        }
        : filter
    );
  }
  // Remove status filter from entities without status
  if (![activeSearchLink.reports, activeSearchLink.models, activeSearchLink.experiments, activeSearchLink.openDatasetVersions, activeSearchLink.pipelineRuns].includes(activeLink)) {
    filters = filters.filter(filter => filter.col !== 'status');
  }

  const encodedFilters = encodeFilters(convertFiltersToRecord(filters));
  return {
    ...(qParams.gq && {q: qParams.gq}),
    ...(qParams.gqreg && {qreg: qParams.gqreg}),
    filter: encodedFilters,
  };
};
