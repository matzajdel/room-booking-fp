import { fromNullable } from '../fp/maybe.js';
import { parseUnknownString, pipe, trimToMaybe } from '../fp/utils.js';
export const sendEither = (res, either, successStatus = 200) => either.fold((error) => res.status(error.httpStatus).json({
    fpType: 'Left',
    ok: false,
    error: {
        code: error.code,
        message: error.message,
    },
}), (data) => res.status(successStatus).json({
    fpType: 'Right',
    ok: true,
    data,
}));
export const sendMaybe = (res, maybe, notFoundMessage) => maybe.fold(() => res.status(404).json({
    fpType: 'None',
    ok: false,
    error: {
        code: 'NOT_FOUND',
        message: notFoundMessage,
    },
}), (data) => res.status(200).json({
    fpType: 'Some',
    ok: true,
    data,
}));
export const sendMaybeOk = (res, maybe, emptyMessage) => maybe.fold(() => res.status(200).json({
    fpType: 'None',
    ok: true,
    data: null,
    message: emptyMessage,
}), (data) => res.status(200).json({
    fpType: 'Some',
    ok: true,
    data,
}));
export const readOptionalParam = (raw) => pipe(fromNullable(raw), (maybe) => maybe.flatMap(parseUnknownString), (maybe) => maybe.flatMap(trimToMaybe));
