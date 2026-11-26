import { z } from 'zod';

export const LoginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập địa chỉ email.')
    .email('Địa chỉ email không hợp lệ.'),
  password: z
    .string()
    .min(6, 'Mật khẩu phải có ít nhất 6 ký tự.')
    .max(128, 'Mật khẩu quá dài.'),
});

export const RegisterSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ và tên phải có ít nhất 2 ký tự.')
      .max(100, 'Họ và tên không vượt quá 100 ký tự.'),
    email: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập địa chỉ email.')
      .email('Địa chỉ email không hợp lệ.'),
    password: z
      .string()
      .min(8, 'Mật khẩu phải có ít nhất 8 ký tự.')
      .regex(
        /^(?=.*[A-Za-z])(?=.*\d).+$/,
        'Mật khẩu phải bao gồm cả chữ cái và chữ số.'
      ),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu.'),
    targetRole: z
      .string()
      .trim()
      .max(120, 'Vị trí mục tiêu không quá 120 ký tự.')
      .optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp.',
    path: ['confirmPassword'],
  });

export type LoginInput = z.infer<typeof LoginSchema>;
export type RegisterInput = z.infer<typeof RegisterSchema>;
