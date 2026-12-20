import {ColHeaderTypeEnum, ISmCol} from '@common/shared/ui-components/data/table/table.consts';

export type TaskTableColFieldsEnum = 'output.result' | 'comment' | 'id' | 'project.name' | 'name' | 'type' | 'status' | 'started' | 'last_update' | 'user.name' | 'tags' | 'active_duration';
export const CARDS_IN_ROW                  = 6;
export const RECENT_TASKS_TABLE_COL_FIELDS = {
  RESULT      : 'output.result' as TaskTableColFieldsEnum,
  COMMENT     : 'comment' as TaskTableColFieldsEnum,
  ID          : 'id' as TaskTableColFieldsEnum,
  PROJECT     : 'project.name' as TaskTableColFieldsEnum,
  NAME        : 'name' as TaskTableColFieldsEnum,
  TYPE        : 'type' as TaskTableColFieldsEnum,
  STATUS      : 'status' as TaskTableColFieldsEnum,
  STARTED     : 'started' as TaskTableColFieldsEnum,
  LAST_UPDATE : 'last_update' as TaskTableColFieldsEnum,
  USER        : 'user.name' as TaskTableColFieldsEnum,
  TAGS        : 'tags' as TaskTableColFieldsEnum,
  RUN_TIME    : 'active_duration' as TaskTableColFieldsEnum,
};

export const RUNNING_TASKS_TABLE_COLS: ISmCol[] = [
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.NAME,
    headerType: ColHeaderTypeEnum.title,
    header: 'NAME',
    disableDrag: true,
    disablePointerEvents: true,
    style: {width: '250px', maxWidth: '400px'}
  },
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.ID,
    headerType: ColHeaderTypeEnum.title,
    header: 'ID',
    disableDrag: true,
    disablePointerEvents: true,
    style: {width: '100px'}
  },
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.TYPE,
    headerType: ColHeaderTypeEnum.title,
    header: 'TYPE',
    bodyStyleClass: 'type-col',
    disableDrag: true,
    disablePointerEvents: true,
  },
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.PROJECT,
    headerType: ColHeaderTypeEnum.title,
    header: 'PROJECT',
    disableDrag: true,
    disablePointerEvents: true,
    style: {maxWidth: '250px'}
  },
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.USER,
    headerType: ColHeaderTypeEnum.title,
    header: 'USER',
    disableDrag: true,
    disablePointerEvents: true,
    style: {maxWidth: '250px'}
  },
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.STARTED,
    headerType: ColHeaderTypeEnum.title,
    header: 'STARTED',
    disableDrag: true,
    disablePointerEvents: true,
  },
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.LAST_UPDATE,
    headerType: ColHeaderTypeEnum.title,
    header: 'UPDATED',
    disableDrag: true,
    disablePointerEvents: true,
  },
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.RUN_TIME,
    headerType: ColHeaderTypeEnum.title,
    header: 'RUN TIME',
    disableDrag: true,
    disablePointerEvents: true,
  },
  {
    id: RECENT_TASKS_TABLE_COL_FIELDS.TAGS,
    headerType: ColHeaderTypeEnum.title,
    header: 'TAGS',
    disableDrag: true,
    disablePointerEvents: true,
    style: {maxWidth: '260px'}
  },
];

export const RECENT_EXPERIMENTS_TABLE_COLS: ISmCol[] = [
  {
    id            : RECENT_TASKS_TABLE_COL_FIELDS.TYPE,
    headerType    : ColHeaderTypeEnum.title,
    header        : 'TYPE',
    bodyStyleClass: 'type-col',
    disableDrag   : true,
    disablePointerEvents: true
  },
  {
    id         : RECENT_TASKS_TABLE_COL_FIELDS.NAME,
    headerType : ColHeaderTypeEnum.title,
    header     : 'TITLE',
    disableDrag: true,
    disablePointerEvents: true

  },
  {
    id         : RECENT_TASKS_TABLE_COL_FIELDS.PROJECT,
    headerType : ColHeaderTypeEnum.title,
    header     : 'PROJECT',
    disableDrag: true,
    disablePointerEvents: true

  },
  {
    id         : RECENT_TASKS_TABLE_COL_FIELDS.STARTED,
    headerType : ColHeaderTypeEnum.title,
    header     : 'STARTED',
    disableDrag: true,
    disablePointerEvents: true

  },
  {
    id         : RECENT_TASKS_TABLE_COL_FIELDS.LAST_UPDATE,
    headerType : ColHeaderTypeEnum.title,
    header     : 'UPDATED',
    disableDrag: true,
    disablePointerEvents: true

  },
  {
    id            : RECENT_TASKS_TABLE_COL_FIELDS.STATUS,
    headerType    : ColHeaderTypeEnum.title,
    header        : 'STATUS',
    bodyStyleClass: 'status-col',
    disableDrag   : true,
    disablePointerEvents: true

  }
];
export const DASHBOARD_PREFIX = 'DASHBOARD_';
