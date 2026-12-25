
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "admin_log": {
                  Row: {
                    "admin_id": string | null,"at": string,"business_id": string,"id": number,"what": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_id"?: string | null,"at"?: string,"business_id": string,"id"?: never,"what": string
                  }
                  Update: {
                    "admin_id"?: string | null,"at"?: string,"business_id"?: string,"id"?: never,"what"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_log_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "admin_notes": string | null,"base_rent_total": number,"business_id": string,"cancelled_at": string | null,"cancelled_by": string | null,"cancelled_reason": string | null,"code": string,"created_at": string,"customer_name": string,"customer_phone": string,"customer_social_or_email": string | null,"deposit_kept": number,"deposit_kept_reason": string | null,"deposit_returned_at": string | null,"destination": string | null,"drive_option": Database["public"]['Enums']["drive_option"],"grand_total": number,"hold_expires_at": string | null,"id": string,"id_photo_deleted_at": string | null,"id_photo_path": string | null,"paid_with": Database["public"]['Enums']["payment_method"] | null,"payment_ref": string | null,"picked_up_at": string | null,"pickup_at": string,"receipt_checked_at": string | null,"receipt_photo_path": string | null,"receipt_sent_at": string | null,"refund_due": number,"refund_until": string | null,"renter_key": string,"reservation_fee": number,"return_at": string,"returned_at": string | null,"security_deposit": number,"status": Database["public"]['Enums']["booking_status"],"surcharge_total": number,"total_days": number,"trip_scope": Database["public"]['Enums']["trip_scope"],"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_notes"?: string | null,"base_rent_total": number,"business_id": string,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"cancelled_reason"?: string | null,"code": string,"created_at"?: string,"customer_name": string,"customer_phone": string,"customer_social_or_email"?: string | null,"deposit_kept"?: number,"deposit_kept_reason"?: string | null,"deposit_returned_at"?: string | null,"destination"?: string | null,"drive_option": Database["public"]['Enums']["drive_option"],"grand_total": number,"hold_expires_at"?: string | null,"id"?: string,"id_photo_deleted_at"?: string | null,"id_photo_path"?: string | null,"paid_with"?: Database["public"]['Enums']["payment_method"] | null,"payment_ref"?: string | null,"picked_up_at"?: string | null,"pickup_at": string,"receipt_checked_at"?: string | null,"receipt_photo_path"?: string | null,"receipt_sent_at"?: string | null,"refund_due"?: number,"refund_until"?: string | null,"renter_key"?: string,"reservation_fee"?: number,"return_at": string,"returned_at"?: string | null,"security_deposit"?: number,"status"?: Database["public"]['Enums']["booking_status"],"surcharge_total"?: number,"total_days": number,"trip_scope": Database["public"]['Enums']["trip_scope"],"vehicle_id": string
                  }
                  Update: {
                    "admin_notes"?: string | null,"base_rent_total"?: number,"business_id"?: string,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"cancelled_reason"?: string | null,"code"?: string,"created_at"?: string,"customer_name"?: string,"customer_phone"?: string,"customer_social_or_email"?: string | null,"deposit_kept"?: number,"deposit_kept_reason"?: string | null,"deposit_returned_at"?: string | null,"destination"?: string | null,"drive_option"?: Database["public"]['Enums']["drive_option"],"grand_total"?: number,"hold_expires_at"?: string | null,"id"?: string,"id_photo_deleted_at"?: string | null,"id_photo_path"?: string | null,"paid_with"?: Database["public"]['Enums']["payment_method"] | null,"payment_ref"?: string | null,"picked_up_at"?: string | null,"pickup_at"?: string,"receipt_checked_at"?: string | null,"receipt_photo_path"?: string | null,"receipt_sent_at"?: string | null,"refund_due"?: number,"refund_until"?: string | null,"renter_key"?: string,"reservation_fee"?: number,"return_at"?: string,"returned_at"?: string | null,"security_deposit"?: number,"status"?: Database["public"]['Enums']["booking_status"],"surcharge_total"?: number,"total_days"?: number,"trip_scope"?: Database["public"]['Enums']["trip_scope"],"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_business_id_vehicle_id_fkey"
      columns: ["business_id","vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"branches": {
                  Row: {
                    "address": string | null,"business_id": string,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"business_id": string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "address"?: string | null,"business_id"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "branches_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"businesses": {
                  Row: {
                    "bank_account_name": string | null,"bank_account_number": string | null,"bank_name": string | null,"base_city": string | null,"brand_button_color": string | null,"brand_color": string | null,"cancel_hours": number | null,"cancel_rule": Database["public"]['Enums']["cancel_rule"],"created_at": string,"gcash_name": string | null,"gcash_number": string | null,"gcash_qr_url": string | null,"hold_hours": number,"id": string,"logo_url": string | null,"maya_name": string | null,"maya_number": string | null,"maya_qr_url": string | null,"messenger_url": string | null,"name": string,"reservation_fee_type": Database["public"]['Enums']["reservation_fee_type"],"reservation_fee_value": number,"slug": string,"usual_deposit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_name"?: string | null,"base_city"?: string | null,"brand_button_color"?: string | null,"brand_color"?: string | null,"cancel_hours"?: number | null,"cancel_rule"?: Database["public"]['Enums']["cancel_rule"],"created_at"?: string,"gcash_name"?: string | null,"gcash_number"?: string | null,"gcash_qr_url"?: string | null,"hold_hours"?: number,"id"?: string,"logo_url"?: string | null,"maya_name"?: string | null,"maya_number"?: string | null,"maya_qr_url"?: string | null,"messenger_url"?: string | null,"name": string,"reservation_fee_type"?: Database["public"]['Enums']["reservation_fee_type"],"reservation_fee_value"?: number,"slug": string,"usual_deposit"?: number | null
                  }
                  Update: {
                    "bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_name"?: string | null,"base_city"?: string | null,"brand_button_color"?: string | null,"brand_color"?: string | null,"cancel_hours"?: number | null,"cancel_rule"?: Database["public"]['Enums']["cancel_rule"],"created_at"?: string,"gcash_name"?: string | null,"gcash_number"?: string | null,"gcash_qr_url"?: string | null,"hold_hours"?: number,"id"?: string,"logo_url"?: string | null,"maya_name"?: string | null,"maya_number"?: string | null,"maya_qr_url"?: string | null,"messenger_url"?: string | null,"name"?: string,"reservation_fee_type"?: Database["public"]['Enums']["reservation_fee_type"],"reservation_fee_value"?: number,"slug"?: string,"usual_deposit"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"date_blocks": {
                  Row: {
                    "business_id": string,"created_at": string,"end_at": string,"id": string,"notes": string | null,"reason": string,"start_at": string,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"end_at": string,"id"?: string,"notes"?: string | null,"reason": string,"start_at": string,"vehicle_id": string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"end_at"?: string,"id"?: string,"notes"?: string | null,"reason"?: string,"start_at"?: string,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "date_blocks_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "date_blocks_business_id_vehicle_id_fkey"
      columns: ["business_id","vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["business_id","id"]
    }
                  ]
                },"invites": {
                  Row: {
                    "business_id": string,"created_at": string,"email": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"email": string,"id"?: string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"email"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invites_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "amount": number,"billing_cycle": Database["public"]['Enums']["billing_cycle"],"business_id": string,"checkout_id": string | null,"description": string,"external_ref": string | null,"extra_vehicles": number,"id": string,"issued_at": string,"kind": string,"paid_at": string | null,"payment_method": string | null,"plan_id": string,"status": Database["public"]['Enums']["invoice_status"],"subscription_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"billing_cycle": Database["public"]['Enums']["billing_cycle"],"business_id": string,"checkout_id"?: string | null,"description": string,"external_ref"?: string | null,"extra_vehicles": number,"id"?: string,"issued_at"?: string,"kind": string,"paid_at"?: string | null,"payment_method"?: string | null,"plan_id": string,"status"?: Database["public"]['Enums']["invoice_status"],"subscription_id": string
                  }
                  Update: {
                    "amount"?: number,"billing_cycle"?: Database["public"]['Enums']["billing_cycle"],"business_id"?: string,"checkout_id"?: string | null,"description"?: string,"external_ref"?: string | null,"extra_vehicles"?: number,"id"?: string,"issued_at"?: string,"kind"?: string,"paid_at"?: string | null,"payment_method"?: string | null,"plan_id"?: string,"status"?: Database["public"]['Enums']["invoice_status"],"subscription_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "business_id": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "business_id"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"booking_id": string,"created_at": string,"id": string,"method": Database["public"]['Enums']["payment_method"],"recorded_by": string | null,"reference": string | null,"type": Database["public"]['Enums']["payment_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"booking_id": string,"created_at"?: string,"id"?: string,"method": Database["public"]['Enums']["payment_method"],"recorded_by"?: string | null,"reference"?: string | null,"type": Database["public"]['Enums']["payment_type"]
                  }
                  Update: {
                    "amount"?: number,"booking_id"?: string,"created_at"?: string,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"recorded_by"?: string | null,"reference"?: string | null,"type"?: Database["public"]['Enums']["payment_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "extra_vehicle_price_annual": number | null,"extra_vehicle_price_monthly": number | null,"features": NonNullable<Json>,"id": string,"max_admin_users": number | null,"name": string,"price_annual": number,"price_monthly": number,"vehicle_limit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "extra_vehicle_price_annual"?: number | null,"extra_vehicle_price_monthly"?: number | null,"features"?: NonNullable<Json>,"id": string,"max_admin_users"?: number | null,"name": string,"price_annual": number,"price_monthly": number,"vehicle_limit"?: number | null
                  }
                  Update: {
                    "extra_vehicle_price_annual"?: number | null,"extra_vehicle_price_monthly"?: number | null,"features"?: NonNullable<Json>,"id"?: string,"max_admin_users"?: number | null,"name"?: string,"price_annual"?: number,"price_monthly"?: number,"vehicle_limit"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"subscriptions": {
                  Row: {
                    "billing_cycle": Database["public"]['Enums']["billing_cycle"],"business_id": string,"closed_at": string | null,"current_period_end": string | null,"current_period_start": string | null,"extra_vehicles": number,"grace_ends_at": string | null,"id": string,"is_founding": boolean,"lock_reason": string | null,"locked_plan_id": string | null,"locked_price_monthly": number | null,"next_period_paid": boolean,"pending_billing_cycle": Database["public"]['Enums']["billing_cycle"] | null,"pending_extra_vehicles": number | null,"pending_plan_id": string | null,"plan_id": string,"status": Database["public"]['Enums']["subscription_status"],"trial_ends_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_cycle"?: Database["public"]['Enums']["billing_cycle"],"business_id": string,"closed_at"?: string | null,"current_period_end"?: string | null,"current_period_start"?: string | null,"extra_vehicles"?: number,"grace_ends_at"?: string | null,"id"?: string,"is_founding"?: boolean,"lock_reason"?: string | null,"locked_plan_id"?: string | null,"locked_price_monthly"?: number | null,"next_period_paid"?: boolean,"pending_billing_cycle"?: Database["public"]['Enums']["billing_cycle"] | null,"pending_extra_vehicles"?: number | null,"pending_plan_id"?: string | null,"plan_id": string,"status"?: Database["public"]['Enums']["subscription_status"],"trial_ends_at"?: string | null
                  }
                  Update: {
                    "billing_cycle"?: Database["public"]['Enums']["billing_cycle"],"business_id"?: string,"closed_at"?: string | null,"current_period_end"?: string | null,"current_period_start"?: string | null,"extra_vehicles"?: number,"grace_ends_at"?: string | null,"id"?: string,"is_founding"?: boolean,"lock_reason"?: string | null,"locked_plan_id"?: string | null,"locked_price_monthly"?: number | null,"next_period_paid"?: boolean,"pending_billing_cycle"?: Database["public"]['Enums']["billing_cycle"] | null,"pending_extra_vehicles"?: number | null,"pending_plan_id"?: string | null,"plan_id"?: string,"status"?: Database["public"]['Enums']["subscription_status"],"trial_ends_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_business_id_fkey"
      columns: ["business_id"]
isOneToOne: true
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_locked_plan_id_fkey"
      columns: ["locked_plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_pending_plan_id_fkey"
      columns: ["pending_plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"super_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vehicles": {
                  Row: {
                    "archived_at": string | null,"branch_id": string | null,"business_id": string,"category": string,"created_at": string,"features_notes": string | null,"fuel_type": string,"id": string,"name_model": string,"out_of_town_surcharge": number,"photo_paths": (string)[],"plate_number": string | null,"sample_picture": string | null,"seats": number,"security_deposit": number | null,"self_drive_rate": number | null,"status": Database["public"]['Enums']["vehicle_status"],"transmission": string,"with_driver_rate": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"branch_id"?: string | null,"business_id": string,"category": string,"created_at"?: string,"features_notes"?: string | null,"fuel_type": string,"id"?: string,"name_model": string,"out_of_town_surcharge"?: number,"photo_paths"?: (string)[],"plate_number"?: string | null,"sample_picture"?: string | null,"seats": number,"security_deposit"?: number | null,"self_drive_rate"?: number | null,"status"?: Database["public"]['Enums']["vehicle_status"],"transmission": string,"with_driver_rate"?: number | null
                  }
                  Update: {
                    "archived_at"?: string | null,"branch_id"?: string | null,"business_id"?: string,"category"?: string,"created_at"?: string,"features_notes"?: string | null,"fuel_type"?: string,"id"?: string,"name_model"?: string,"out_of_town_surcharge"?: number,"photo_paths"?: (string)[],"plate_number"?: string | null,"sample_picture"?: string | null,"seats"?: number,"security_deposit"?: number | null,"self_drive_rate"?: number | null,"status"?: Database["public"]['Enums']["vehicle_status"],"transmission"?: string,"with_driver_rate"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicles_business_id_branch_id_fkey"
      columns: ["business_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["business_id","id"]
    },{
      foreignKeyName: "vehicles_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invite":
{ Args: { "invite": string }; Returns: undefined
                           },
"add_car_photo":
{ Args: { "car": string,"photo": string }; Returns: (string)[][]
                           },
"admin_extend_trial":
{ Args: { "days": number,"shop": string }; Returns: undefined
                           },
"admin_founding_price":
{ Args: { "plan"?: string,"price"?: number,"shop": string }; Returns: undefined
                           },
"admin_history":
{ Args: { "shop": string }; Returns: {
              "at": string,"id": number,"what": string
            }[]
                           },
"admin_invoices":
{ Args: { "shop": string }; Returns: {
              "amount": number,"checkout_id": string,"description": string,"external_ref": string,"id": string,"issued_at": string,"paid_at": string,"payment_method": string,"status": Database["public"]['Enums']["invoice_status"]
            }[]
                           },
"admin_lock":
{ Args: { "reason": string,"shop": string }; Returns: undefined
                           },
"admin_mark_paid":
{ Args: { "how": string,"invoice": string,"reference"?: string }; Returns: undefined
                           },
"admin_quote":
{ Args: { "shop": string,"want_cycle": Database["public"]['Enums']["billing_cycle"],"want_extra": number,"want_plan": string }; Returns: {
              "from_then": number,"kind": string,"pay_now": number,"problem": string,"starts": string,"until": string
            }[]
                           },
"admin_record_payment":
{ Args: { "how": string,"reference"?: string,"seen": number,"shop": string,"want_cycle": Database["public"]['Enums']["billing_cycle"],"want_extra": number,"want_plan": string }; Returns: undefined
                           },
"admin_save_contact":
{ Args: { "new_address": string,"new_company": string,"new_email": string,"new_messenger": string }; Returns: undefined
                           },
"admin_shops":
{ Args: { "shop"?: string,"show"?: Database["public"]['Enums']["subscription_status"],"typed"?: string }; Returns: {
              "billing_cycle": Database["public"]['Enums']["billing_cycle"],"car_limit": number,"cars": number,"city": string,"closed_at": string,"created_at": string,"current_period_end": string,"extra_vehicles": number,"grace_ends_at": string,"id": string,"last_used": string,"lock_reason": string,"locked_plan_id": string,"locked_price_monthly": number,"messenger_url": string,"name": string,"new_bookings": number,"next_period_paid": boolean,"owner_email": string,"owner_name": string,"pending_billing_cycle": Database["public"]['Enums']["billing_cycle"],"pending_extra_vehicles": number,"pending_plan_id": string,"people": number,"plan_id": string,"slug": string,"status": Database["public"]['Enums']["subscription_status"],"trial_ends_at": string
            }[]
                           },
"admin_totals":
{ Args: Record<PropertyKey, never>; Returns: {
              "monthly": number,"shops": number,"status": Database["public"]['Enums']["subscription_status"]
            }[]
                           },
"admin_unlock":
{ Args: { "shop": string }; Returns: undefined
                           },
"archive_car":
{ Args: { "car": string }; Returns: undefined
                           },
"attach_checkout":
{ Args: { "checkout": string,"invoice": string }; Returns: undefined
                           },
"block_dates":
{ Args: { "block_from": string,"block_until": string,"car": string,"note"?: string,"why": string }; Returns: string
                           },
"cancel_booking":
{ Args: { "booking": string,"give_back_fee": boolean,"why": string }; Returns: undefined
                           },
"cancel_my_booking":
{ Args: { "key": string }; Returns: undefined
                           },
"change_plan_later":
{ Args: { "want_cycle": Database["public"]['Enums']["billing_cycle"],"want_extra": number,"want_plan": string }; Returns: undefined
                           },
"check_fee":
{ Args: { "arrived": boolean,"booking": string,"how"?: Database["public"]['Enums']["payment_method"],"why"?: string }; Returns: undefined
                           },
"close_shop":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"count_bookings":
{ Args: { "shop": string }; Returns: {
              "bookings": number,"status": Database["public"]['Enums']["booking_status"]
            }[]
                           },
"create_shop":
{ Args: { "shop_city": string,"shop_name": string,"shop_slug": string }; Returns: string
                           },
"delete_shop":
{ Args: { "shop": string }; Returns: undefined
                           },
"end_trip":
{ Args: { "booking": string,"deposit"?: number,"deposit_how"?: Database["public"]['Enums']["payment_method"],"kept"?: number,"paid"?: number,"paid_how"?: Database["public"]['Enums']["payment_method"],"why"?: string }; Returns: undefined
                           },
"find_bookings":
{ Args: { "shop": string,"show"?: Database["public"]['Enums']["booking_status"],"typed"?: string }; Returns: {
              "admin_notes": string | null,
"base_rent_total": number,
"business_id": string,
"cancelled_at": string | null,
"cancelled_by": string | null,
"cancelled_reason": string | null,
"code": string,
"created_at": string,
"customer_name": string,
"customer_phone": string,
"customer_social_or_email": string | null,
"deposit_kept": number,
"deposit_kept_reason": string | null,
"deposit_returned_at": string | null,
"destination": string | null,
"drive_option": Database["public"]['Enums']["drive_option"],
"grand_total": number,
"hold_expires_at": string | null,
"id": string,
"id_photo_deleted_at": string | null,
"id_photo_path": string | null,
"paid_with": Database["public"]['Enums']["payment_method"] | null,
"payment_ref": string | null,
"picked_up_at": string | null,
"pickup_at": string,
"receipt_checked_at": string | null,
"receipt_photo_path": string | null,
"receipt_sent_at": string | null,
"refund_due": number,
"refund_until": string | null,
"renter_key": string,
"reservation_fee": number,
"return_at": string,
"returned_at": string | null,
"security_deposit": number,
"status": Database["public"]['Enums']["booking_status"],
"surcharge_total": number,
"total_days": number,
"trip_scope": Database["public"]['Enums']["trip_scope"],
"vehicle_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "bookings"
        isOneToOne: false
        isSetofReturn: true
      } },
"finish_receipt":
{ Args: { "key": string }; Returns: undefined
                           },
"id_photos_removed":
{ Args: { "bookings": (string)[] }; Returns: undefined
                           },
"invite_admin":
{ Args: { "invite_email": string }; Returns: undefined
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"make_main_car_photo":
{ Args: { "car": string,"photo": string }; Returns: (string)[][]
                           },
"monthly_income":
{ Args: { "months"?: number,"shop": string }; Returns: {
              "amount": number,"month": string
            }[]
                           },
"my_booking":
{ Args: { "key": string,"shop_slug": string }; Returns: {
              "base_rent_total": number,"branch_address": string,"branch_name": string,"cancelled_by": string,"cancelled_reason": string,"category": string,"code": string,"deposit_kept": number,"deposit_kept_reason": string,"deposit_returned_at": string,"destination": string,"drive_option": Database["public"]['Enums']["drive_option"],"grand_total": number,"hold_expires_at": string,"name_model": string,"pay_to": Json,"payments": Json,"photo_paths": (string)[],"pickup_at": string,"receipt_checked_at": string,"receipt_sent_at": string,"refund_due": number,"refund_until": string,"reservation_fee": number,"return_at": string,"sample_picture": string,"security_deposit": number,"status": Database["public"]['Enums']["booking_status"],"surcharge_total": number,"total_days": number,"trip_scope": Database["public"]['Enums']["trip_scope"]
            }[]
                           },
"my_invites":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"shop_name": string
            }[]
                           },
"my_limits":
{ Args: Record<PropertyKey, never>; Returns: {
              "cars": number,"people": number
            }[]
                           },
"my_team":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"name": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
            }[]
                           },
"old_accounts":
{ Args: Record<PropertyKey, never>; Returns: {
              "account": string
            }[]
                           },
"old_id_photos":
{ Args: { "amount": number }; Returns: {
              "booking": string,"path": string
            }[]
                           },
"open_booking":
{ Args: { "booking_code": string,"renter_phone": string,"shop_slug": string }; Returns: string
                           },
"open_matters":
{ Args: { "shop": string }; Returns: {
              "admin_notes": string | null,
"base_rent_total": number,
"business_id": string,
"cancelled_at": string | null,
"cancelled_by": string | null,
"cancelled_reason": string | null,
"code": string,
"created_at": string,
"customer_name": string,
"customer_phone": string,
"customer_social_or_email": string | null,
"deposit_kept": number,
"deposit_kept_reason": string | null,
"deposit_returned_at": string | null,
"destination": string | null,
"drive_option": Database["public"]['Enums']["drive_option"],
"grand_total": number,
"hold_expires_at": string | null,
"id": string,
"id_photo_deleted_at": string | null,
"id_photo_path": string | null,
"paid_with": Database["public"]['Enums']["payment_method"] | null,
"payment_ref": string | null,
"picked_up_at": string | null,
"pickup_at": string,
"receipt_checked_at": string | null,
"receipt_photo_path": string | null,
"receipt_sent_at": string | null,
"refund_due": number,
"refund_until": string | null,
"renter_key": string,
"reservation_fee": number,
"return_at": string,
"returned_at": string | null,
"security_deposit": number,
"status": Database["public"]['Enums']["booking_status"],
"surcharge_total": number,
"total_days": number,
"trip_scope": Database["public"]['Enums']["trip_scope"],
"vehicle_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "bookings"
        isOneToOne: false
        isSetofReturn: true
      } },
"plan_quote":
{ Args: { "want_cycle": Database["public"]['Enums']["billing_cycle"],"want_extra": number,"want_plan": string }; Returns: {
              "from_then": number,"kind": string,"pay_now": number,"problem": string,"starts": string,"until": string
            }[]
                           },
"record_payment":
{ Args: { "amount": number,"booking": string,"how": Database["public"]['Enums']["payment_method"],"kind": Database["public"]['Enums']["payment_type"] }; Returns: undefined
                           },
"remove_car_photo":
{ Args: { "car": string,"photo": string }; Returns: (string)[][]
                           },
"rentako_contact":
{ Args: Record<PropertyKey, never>; Returns: {
              "address": string,"company": string,"email": string,"messenger_url": string
            }[]
                           },
"reopen_shop":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"report_bookings":
{ Args: { "ends": string,"shop": string,"starts": string }; Returns: {
              "bookings": number,"status": Database["public"]['Enums']["booking_status"]
            }[]
                           },
"report_cars":
{ Args: { "ends": string,"shop": string,"starts": string }; Returns: {
              "car": string,"days": number,"days_out": number,"earned": number,"trips": number
            }[]
                           },
"report_deposits":
{ Args: { "ends": string,"shop": string,"starts": string }; Returns: {
              "held": number,"kept": number,"received": number,"renters": number,"returned": number
            }[]
                           },
"report_months":
{ Args: { "shop": string,"year": number }; Returns: {
              "month": string,"received": number,"refunded": number
            }[]
                           },
"reserve_car":
{ Args: { "car": string,"connection"?: string,"drive": Database["public"]['Enums']["drive_option"],"going_to": string,"pickup": string,"renter_contact"?: string,"renter_name": string,"renter_phone": string,"return_time": string,"shop_slug": string,"trip": Database["public"]['Enums']["trip_scope"] }; Returns: {
              "booking_code": string,"id_photo": string,"key": string
            }[]
                           },
"return_deposit":
{ Args: { "booking": string,"how": Database["public"]['Enums']["payment_method"],"kept"?: number,"why"?: string }; Returns: undefined
                           },
"save_booking_note":
{ Args: { "booking": string,"note": string }; Returns: undefined
                           },
"save_branch":
{ Args: { "branch"?: string,"branch_address"?: string,"branch_name": string,"cars_in"?: (string)[],"cars_out"?: (string)[] }; Returns: string
                           },
"settle_invoice":
{ Args: { "checkout": string,"how": string,"paid": number,"payment": string }; Returns: undefined
                           },
"shop_cars":
{ Args: { "shop_slug": string }; Returns: {
              "branch_address": string,"branch_name": string,"busy_from": (string)[],"busy_until": (string)[],"category": string,"features_notes": string,"fuel_type": string,"id": string,"in_maintenance": boolean,"name_model": string,"out_of_town_surcharge": number,"photo_paths": (string)[],"plate_ending": string,"sample_picture": string,"seats": number,"security_deposit": number,"self_drive_rate": number,"transmission": string,"with_driver_rate": number
            }[]
                           },
"shop_page":
{ Args: { "shop_slug": string }; Returns: {
              "base_city": string,"brand_button_color": string,"brand_color": string,"cancel_hours": number,"cancel_rule": Database["public"]['Enums']["cancel_rule"],"hold_hours": number,"logo_url": string,"messenger_url": string,"name": string,"own_look": boolean,"reservation_fee_type": Database["public"]['Enums']["reservation_fee_type"],"reservation_fee_value": number,"takes_bookings": boolean
            }[]
                           },
"shops_to_delete":
{ Args: Record<PropertyKey, never>; Returns: {
              "shop": string
            }[]
                           },
"start_payment":
{ Args: { "seen": number,"want_cycle": Database["public"]['Enums']["billing_cycle"],"want_extra": number,"want_plan": string }; Returns: {
              "amount": number,"description": string,"invoice": string
            }[]
                           },
"start_receipt":
{ Args: { "how": Database["public"]['Enums']["payment_method"],"key": string }; Returns: string
                           },
"start_trip":
{ Args: { "booking": string,"deposit"?: number,"deposit_how"?: Database["public"]['Enums']["payment_method"],"paid"?: number,"paid_how"?: Database["public"]['Enums']["payment_method"] }; Returns: undefined
                           },
"unblock_dates":
{ Args: { "block": string }; Returns: undefined
                           },
"undo_deposit_return":
{ Args: { "booking": string }; Returns: undefined
                           },
"undo_payment":
{ Args: { "payment": string }; Returns: undefined
                           },
"undo_reservation":
{ Args: { "id_photo": string }; Returns: undefined
                           },
"undo_trip_step":
{ Args: { "booking": string,"was": Database["public"]['Enums']["booking_status"] }; Returns: undefined
                           },
"void_invoice":
{ Args: { "checkout"?: string,"invoice": string }; Returns: undefined
                           }
          }
          Enums: {
            "billing_cycle": "monthly"|"annual","booking_status": "held"|"payment_submitted"|"confirmed"|"active"|"completed"|"cancelled"|"expired","cancel_rule": "non_refundable"|"refundable_before","drive_option": "self_drive"|"with_driver","invoice_status": "unpaid"|"paid"|"void","member_role": "owner"|"admin","payment_method": "gcash"|"maya"|"bank"|"cash"|"gateway","payment_type": "reservation_fee"|"balance"|"deposit"|"deposit_refund"|"refund","reservation_fee_type": "fixed"|"percent","subscription_status": "trial"|"active"|"past_due"|"locked"|"cancelled","trip_scope": "in_town"|"out_of_town","vehicle_status": "available"|"maintenance"|"hidden"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "billing_cycle": ["monthly", "annual"],"booking_status": ["held", "payment_submitted", "confirmed", "active", "completed", "cancelled", "expired"],"cancel_rule": ["non_refundable", "refundable_before"],"drive_option": ["self_drive", "with_driver"],"invoice_status": ["unpaid", "paid", "void"],"member_role": ["owner", "admin"],"payment_method": ["gcash", "maya", "bank", "cash", "gateway"],"payment_type": ["reservation_fee", "balance", "deposit", "deposit_refund", "refund"],"reservation_fee_type": ["fixed", "percent"],"subscription_status": ["trial", "active", "past_due", "locked", "cancelled"],"trip_scope": ["in_town", "out_of_town"],"vehicle_status": ["available", "maintenance", "hidden"]
          }
        }
} as const
