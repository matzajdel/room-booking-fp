import { type Response } from 'express';
import { type DomainError } from '../domain/types.js';
import { type Either } from '../fp/either.js';
import { fromNullable, type Maybe } from '../fp/maybe.js';
import { parseUnknownString, pipe, trimToMaybe } from '../fp/utils.js';

export const sendEither = <T>(
  res: Response,
  either: Either<DomainError, T>,
  successStatus = 200
): Response =>
  either.fold(
    (error) =>
      res.status(error.httpStatus).json({
        fpType: 'Left',
        ok: false,
        error: {
          code: error.code,
          message: error.message,
        },
      }),
    (data) =>
      res.status(successStatus).json({
        fpType: 'Right',
        ok: true,
        data,
      })
  );

export const sendMaybe = <T>(
  res: Response,
  maybe: Maybe<T>,
  notFoundMessage: string
): Response =>
  maybe.fold(
    () =>
      res.status(404).json({
        fpType: 'None',
        ok: false,
        error: {
          code: 'NOT_FOUND',
          message: notFoundMessage,
        },
      }),
    (data) =>
      res.status(200).json({
        fpType: 'Some',
        ok: true,
        data,
      })
  );

export const sendMaybeOk = <T>(
  res: Response,
  maybe: Maybe<T>,
  emptyMessage: string
): Response =>
  maybe.fold(
    () =>
      res.status(200).json({
        fpType: 'None',
        ok: true,
        data: null,
        message: emptyMessage,
      }),
    (data) =>
      res.status(200).json({
        fpType: 'Some',
        ok: true,
        data,
      })
  );

export const readOptionalParam = (raw: unknown): Maybe<string> =>
  pipe(
    fromNullable(raw),
    (maybe) => maybe.flatMap(parseUnknownString),
    (maybe) => maybe.flatMap(trimToMaybe)
  );
