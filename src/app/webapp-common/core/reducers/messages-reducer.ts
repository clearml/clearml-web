import * as actions from '../actions/layout.actions';

const initialState = {
  visible: false,
  severity: null as string | null,
  message: null as string | null
};


export function messagesReducer(state = initialState, action: any) {

  switch (action.type) {
    case actions.addMessage:
      return {
        visible: true,
        severity: action.payload.severity,
        message : action.payload.msg
      };
    case actions.removeMessage:
      return {
        visible: false
      };
    default:
      return state;
  }
}
